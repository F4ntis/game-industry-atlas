Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$nativeExecutable = Join-Path $repositoryRoot "apps/desktop/native-rust/target/release/game-industry-atlas-native.exe"
$installerDirectory = Join-Path $repositoryRoot "apps/desktop/src-tauri/target/release/bundle/nsis"
$manifestPath = Join-Path $repositoryRoot "apps/desktop/native-rust/target/release/windows-build-manifest.json"

function Get-PeMetadata {
    param(
        [Parameter(Mandatory = $true)]
        [string] $Path
    )

    $stream = [System.IO.File]::OpenRead($Path)
    try {
        $reader = [System.IO.BinaryReader]::new($stream)
        if ($stream.Length -lt 256 -or $reader.ReadUInt16() -ne 0x5A4D) {
            throw "The file is missing a valid DOS/PE header: $Path"
        }

        $stream.Position = 0x3C
        $peOffset = [long] $reader.ReadInt32()
        if ($peOffset -lt 0 -or $peOffset -gt ($stream.Length - 24)) {
            throw "The PE header offset is outside the file: $Path"
        }

        $stream.Position = $peOffset
        if ($reader.ReadUInt32() -ne 0x00004550) {
            throw "The PE signature is invalid: $Path"
        }

        $machine = [int] $reader.ReadUInt16()
        $sectionCount = [int] $reader.ReadUInt16()
        [void] $reader.ReadBytes(12)
        $optionalHeaderSize = [int] $reader.ReadUInt16()
        [void] $reader.ReadUInt16()
        $optionalHeaderOffset = $stream.Position

        if ($optionalHeaderSize -lt 96) {
            throw "The PE optional header is truncated: $Path"
        }

        $magic = [int] $reader.ReadUInt16()
        if ($magic -notin @(0x10B, 0x20B)) {
            throw ("Unsupported PE optional-header magic 0x{0:X}: {1}" -f $magic, $Path)
        }

        $dataDirectoryOffset = if ($magic -eq 0x20B) { 112 } else { 96 }
        if ($optionalHeaderSize -lt ($dataDirectoryOffset + 24)) {
            throw "The PE resource data-directory entry is missing: $Path"
        }

        $stream.Position = $optionalHeaderOffset + $dataDirectoryOffset + 16
        $resourceRva = [long] $reader.ReadUInt32()
        $resourceSize = [long] $reader.ReadUInt32()
        if ($resourceRva -eq 0 -or $resourceSize -lt 16) {
            throw "The PE file has no usable resource directory: $Path"
        }

        $sectionTableOffset = $optionalHeaderOffset + $optionalHeaderSize
        $sections = @()
        $stream.Position = $sectionTableOffset
        for ($index = 0; $index -lt $sectionCount; $index++) {
            [void] $reader.ReadBytes(8)
            $virtualSize = [long] $reader.ReadUInt32()
            $virtualAddress = [long] $reader.ReadUInt32()
            $rawSize = [long] $reader.ReadUInt32()
            $rawPointer = [long] $reader.ReadUInt32()
            [void] $reader.ReadBytes(16)
            $sections += [pscustomobject] @{
                VirtualSize = $virtualSize
                VirtualAddress = $virtualAddress
                RawSize = $rawSize
                RawPointer = $rawPointer
            }
        }

        $resourceFileOffset = $null
        foreach ($section in $sections) {
            $sectionSpan = [Math]::Max($section.VirtualSize, $section.RawSize)
            $delta = $resourceRva - $section.VirtualAddress
            if ($delta -ge 0 -and $delta -lt $sectionSpan) {
                if (($delta + $resourceSize) -gt $section.RawSize) {
                    throw "The PE resource directory extends beyond raw section data: $Path"
                }
                $resourceFileOffset = $section.RawPointer + $delta
                break
            }
        }

        if ($null -eq $resourceFileOffset -or
            $resourceFileOffset -lt 0 -or
            ($resourceFileOffset + $resourceSize) -gt $stream.Length) {
            throw "The PE resource RVA could not be mapped to valid file data: $Path"
        }

        $stream.Position = $resourceFileOffset + 12
        $namedEntryCount = [int] $reader.ReadUInt16()
        $idEntryCount = [int] $reader.ReadUInt16()
        $rootEntryCount = $namedEntryCount + $idEntryCount
        if ($rootEntryCount -gt 4096) {
            throw "The PE resource directory contains an unreasonable number of root entries: $Path"
        }

        $resourceTypes = [System.Collections.Generic.HashSet[int]]::new()
        for ($index = 0; $index -lt $rootEntryCount; $index++) {
            $nameOrId = [long] $reader.ReadUInt32()
            [void] $reader.ReadUInt32()
            if ($nameOrId -lt 2147483648) {
                [void] $resourceTypes.Add([int] ($nameOrId -band 0xFFFF))
            }
        }

        $versionInfo = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($Path)
        return [pscustomobject] @{
            Path = $Path
            Bytes = $stream.Length
            Machine = $machine
            MachineName = switch ($machine) {
                0x8664 { "x64" }
                0x014C { "x86" }
                0xAA64 { "ARM64" }
                default { "unknown" }
            }
            OptionalHeaderMagic = $magic
            HasResourceDirectory = $true
            HasIconResource = $resourceTypes.Contains(3)
            HasGroupIconResource = $resourceTypes.Contains(14)
            ProductName = $versionInfo.ProductName
            FileDescription = $versionInfo.FileDescription
            CompanyName = $versionInfo.CompanyName
            FileVersion = $versionInfo.FileVersion
            ProductVersion = $versionInfo.ProductVersion
            Sha256 = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
        }
    }
    finally {
        $stream.Dispose()
    }
}

if (-not (Test-Path -LiteralPath $nativeExecutable -PathType Leaf)) {
    throw "The native Rust release executable was not produced: $nativeExecutable"
}
if (-not (Test-Path -LiteralPath $installerDirectory -PathType Container)) {
    throw "The NSIS output directory does not exist: $installerDirectory"
}

$installers = @(Get-ChildItem -LiteralPath $installerDirectory -File -Filter "*_x64-setup.exe")
if ($installers.Count -ne 1) {
    throw "Expected exactly one x64 NSIS setup executable, found $($installers.Count)."
}

$native = Get-PeMetadata -Path $nativeExecutable
$installer = Get-PeMetadata -Path $installers[0].FullName

if ($native.Bytes -lt 1MB) {
    throw "The native Rust executable is unexpectedly small ($($native.Bytes) bytes)."
}
if ($native.Machine -ne 0x8664 -or $native.OptionalHeaderMagic -ne 0x20B) {
    throw "The native Rust executable must be a 64-bit PE32+ x86-64 application."
}
if (-not $native.HasIconResource -or -not $native.HasGroupIconResource) {
    throw "The native Rust executable is missing RT_ICON or RT_GROUP_ICON PE resources."
}
if ($native.ProductName -ne "GAME INDUSTRY ATLAS") {
    throw "The native Rust executable has an unexpected ProductName: '$($native.ProductName)'."
}
if ($native.FileDescription -ne "GAME INDUSTRY ATLAS - Native Desktop Client") {
    throw "The native Rust executable has an unexpected FileDescription: '$($native.FileDescription)'."
}
if ($native.CompanyName -ne "F4ntis") {
    throw "The native Rust executable has an unexpected CompanyName: '$($native.CompanyName)'."
}

if ($installer.Bytes -lt 100KB) {
    throw "The NSIS installer is unexpectedly small ($($installer.Bytes) bytes)."
}
if ($installer.Machine -notin @(0x014C, 0x8664) -or
    $installer.OptionalHeaderMagic -notin @(0x10B, 0x20B)) {
    throw "The NSIS setup file does not have a supported x86/x64 PE header."
}

$manifest = [ordered] @{
    schemaVersion = 1
    commit = $env:GITHUB_SHA
    createdAt = [DateTime]::UtcNow.ToString("o")
    nativeExecutable = $native
    nsisInstaller = $installer
}

$manifestJson = $manifest | ConvertTo-Json -Depth 6
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText($manifestPath, $manifestJson + [Environment]::NewLine, $utf8NoBom)

Write-Host "Windows artifact validation passed."
Write-Host ("Native Rust: {0:N0} bytes, {1}, SHA-256 {2}" -f $native.Bytes, $native.MachineName, $native.Sha256)
Write-Host ("NSIS setup:  {0:N0} bytes, PE {1}, SHA-256 {2}" -f $installer.Bytes, $installer.MachineName, $installer.Sha256)
Write-Host "PE resource directory, icon resources and native product version metadata verified."
Write-Host "Manifest: $manifestPath"

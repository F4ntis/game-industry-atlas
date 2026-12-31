!macro NSIS_HOOK_POSTINSTALL
  ; Ensure the first 0.4.1 install/upgrade creates a desktop shortcut.
  ; The registry marker prevents later updates from recreating one
  ; after the user deliberately removes it.
  ${If} $NoShortcutMode != 1
    ReadRegStr $0 SHCTX "${UNINSTKEY}" "DesktopShortcutInitialized"
    ${If} $0 != "1"
      Call CreateOrUpdateDesktopShortcut
      WriteRegStr SHCTX "${UNINSTKEY}" "DesktopShortcutInitialized" "1"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREFINISHPAGE
  ; The post-install hook already creates the shortcut.
  !undef MUI_FINISHPAGE_SHOWREADME
!macroend

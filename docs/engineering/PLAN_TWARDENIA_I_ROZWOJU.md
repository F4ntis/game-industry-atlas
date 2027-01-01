# GAME INDUSTRY ATLAS — nadrzędny plan techniczny, hardening i wydania

**Wersja dokumentu:** 1.1  
**Stan audytu:** 31 grudnia 2026 r.  
**Zakres:** publiczna strona GitHub Pages/PWA, aplikacja Windows Tauri (obecne wydanie), równoległy klient natywny Rust, Next.js API, PostgreSQL/PostGIS, worker, CI/CD i dokumentacja.  
**Stan repozytorium:** audyt gałęzi `feat/desktop-native-rust`, PR #19; wyniki testów należy sprawdzać dla aktualnego HEAD PR, a nie przenosić statusu między commitami.
**Status:** plan operacyjny i lista kryteriów odbioru; pozycje oznaczone jako planowane lub nieodebrane nie są deklaracją wdrożenia.

---

## 1. Cel i zasady odbioru

Celem GIA jest dostarczenie wiarygodnego atlasu branży gier, a nie tylko interfejsu, który wygląda na kompletny. Produkt ma pokazywać informacje, których pochodzenie, zakres, data obserwacji i prawa do publikacji są znane. Nieznane dane pozostają nieznane. Automatyczne odkrycie rekordu nie oznacza zatwierdzenia.

Nie da się uczciwie zagwarantować, że „nigdy nie wystąpi żaden błąd”. Można natomiast ograniczyć prawdopodobieństwo awarii, zmniejszyć ich skutki, wykrywać regresje i zapewnić bezpieczny powrót do poprzedniej wersji. Każda istotna funkcja otrzymuje:
1. jawny kontrakt wejścia i wyjścia;
2. limit czasu, rozmiaru i częstotliwości;
3. stan ładowania, brak danych, błąd i możliwość ponowienia;
4. regułę anulowania albo odrzucania nieaktualnych wyników;
5. test pozytywny, negatywny i przynajmniej jeden test awarii;
6. kryterium akceptacji oraz właściciela operacyjnego.

**Zasada wydania:** brak wymaganej kontroli oznacza „niezweryfikowane”, a nie „działa”. Zielony test jednostkowy nie zastępuje testu integracyjnego, testu instalatora ani ręcznej akceptacji produktu.

## 2. Nienaruszalne granice architektury

| Element | Odpowiedzialność | Czego nie może robić |
| --- | --- | --- |
| site/ — GitHub Pages | Publiczny, statyczny interfejs i jawny plik JSON snapshotu; PWA i offline cache | Uruchamiać Next.js, wykonywać zapytań SQL, przechowywać sekrety, obsługiwać prywatnej moderacji |
| apps/web/ — Next.js | Serwer WWW, publiczne API, Auth.js/GitHub OAuth, chronione operacje | Ujawniać prywatnych danych w publicznych odpowiedziach lub snapshotach |
| packages/database/ | Schemat, migracje, zapytania i transakcje PostgreSQL/PostGIS | Przyjmować niezaufane zapytania jako SQL albo publikować rekordy bez sprawdzenia praw |
| apps/worker/ | Odkrywanie i staging danych z zewnętrznych źródeł | Samodzielnie zatwierdzać/publikować kandydatów bez dozwolonego procesu review |
| Tauri Desktop v0.4.0 | Obecnie dystrybuowany klient Windows | Zastępować serwera, przechowywać kluczy dostawców ani używać Pages snapshotu jako źródła danych |
| apps/desktop/native-rust/ | Równoległy prototyp klienta eframe/egui | Być nazywanym wydaniem produkcyjnym przed parytetem funkcji i akceptacją Windows |

GitHub Pages, aplikacja desktopowa i backend są trzema niezależnymi elementami. Statyczna strona może publikować wyłącznie rekordy zatwierdzone do publicznego udostępnienia. Desktop pobiera aktualne dane z API. Backend jest jedynym miejscem, w którym znajdują się poświadczenia dostawców i bezpośredni dostęp do bazy.

### Przepływ danych

~~~text
Źródła zewnętrzne
  -> worker: limit, normalizacja, deduplikacja, staging
  -> evidence + source policy + rights review
  -> człowiek: approve / reject / duplicate
  -> canonical database + provenance + audit
  -> public API / kontrolowany snapshot
  -> statyczna strona lub klient desktopowy

Auth.js / role / moderation -> wyłącznie Next.js API + PostgreSQL
~~~

Dane surowe, prywatne kolejki, identyfikatory kont, notatki moderatorów i logi operacyjne nie trafiają do publicznego snapshotu. Przed każdą publikacją ponownie sprawdza się status źródła, evidence i uprawnienia do redystrybucji.

## 3. Mapa repozytorium i źródła prawdy

- README.md — publiczny opis projektu i uruchomienie lokalne.
- docs/product/GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md — zakres funkcjonalny produktu.
- docs/product/AUDYT_PRZED_IMPLEMENTACJĄ.md — ryzyka produktowe i jakość danych.
- docs/engineering/IMPLEMENTATION_STATUS.md — aktualny status implementacji; aktualizować po każdym etapie.
- docs/engineering/NATIVE_RUST_DESKTOP_MIGRATION.md — etapy migracji natywnej.
- docs/engineering/WINDOWS_DESKTOP_APP.md — obecny desktop Windows i jego API.
- docs/engineering/GITHUB_PAGES.md oraz docs/product/GITHUB_PAGES_PRODUCT_PLAN.md — granica statycznej strony.
- docs/engineering/SEC_EDGAR.md, GG_DEALS_PRICING.md, AUTHENTICATION_AND_ACCESS.md i dokumenty źródeł — kontrakty integracji.
- DATA_LICENSES.md, ASSET_REGISTER.md, THIRD_PARTY_NOTICES.md — prawa do danych, grafik i komponentów.
- .github/workflows/ — wykonywalna definicja kontroli i wydań.

Dokumentacja opisuje intencję; kod i testy są dowodem zachowania. Jeżeli opis i kod się różnią, przed wydaniem należy ustalić właściwy kontrakt, poprawić jedno i drugie, a nie tylko zmienić status na ukończone.

## 4. Uruchomienie od pustego środowiska

### 4.1. Wymagania lokalne

- Git i dostęp do repozytorium.
- Node.js zgodny z engines w root package.json (obecnie >=22.18.0).
- npm zgodny z lockfile i workspaces.
- Python 3 do walidacji dokumentacji i statycznej strony.
- Docker Desktop / Docker Engine z Compose do lokalnego PostgreSQL 18 + PostGIS 3.7.
- Dla natywnego klienta: Rust 1.95 lub nowszy oraz toolchain/linker wymagany przez Windows.
- Dla Tauri: wymagania Windows WebView2, NSIS i narzędzia opisane w apps/desktop/README.md.

Wersje narzędzi należy przypinać lub kontrolować CI. Nie aktualizować Node, Rust, Next.js, eframe ani GitHub Actions w tym samym commicie co zmiana logiki biznesowej, jeśli nie jest to konieczne.

### 4.2. Instalacja i środowisko

PowerShell, z katalogu repozytorium:

~~~powershell
git clone https://github.com/F4ntis/game-industry-atlas.git
Set-Location game-industry-atlas
Copy-Item .env.example .env.local
npm ci
~~~

Wartości w .env.example są wyłącznie lokalnymi przykładami. Przed uruchomieniem uzupełnij wyłącznie te klucze, które są potrzebne do konkretnego zadania. Nie kopiuj produkcyjnych sekretów do repozytorium, logów, klienta desktopowego ani strony.

### 4.3. Baza danych

~~~powershell
docker compose up -d database
npm run db:migrate
npm run db:status
npm run db:test
~~~

Najpierw sprawdź healthcheck kontenera, a potem status migracji. Migracje muszą być idempotentne, posiadać checksumy i być uruchamiane przed wdrożeniem kodu wymagającego nowych kolumn. Nigdy nie naprawiaj produkcyjnego schematu ręcznie bez migracji i wpisu w dokumentacji. Test smoke ma kończyć transakcję rollbackiem; nie wolno kierować go do produkcyjnej bazy.

### 4.4. Kontrola aplikacji

~~~powershell
npm run validate:app
npm run validate:docs
npm run lint
npm run typecheck
npm run build
npm run wikidata:test
npm run official-sites:test
npm run sec-edgar:test
~~~

Dla bazy wymagane są oba przebiegi npm run db:test po migracjach. Pierwszy test sprawdza funkcjonalność, drugi wykrywa pozostawione dane lub niedeterministyczny rollback.

Uruchomienie serwera lokalnego:

~~~powershell
npm run dev
~~~

### 4.5. Natywny Rust — oddzielna kontrola

~~~powershell
cargo fmt --manifest-path apps/desktop/native-rust/Cargo.toml -- --check
cargo test --manifest-path apps/desktop/native-rust/Cargo.toml --locked
cargo clippy --manifest-path apps/desktop/native-rust/Cargo.toml --all-targets --locked -- -D warnings
cargo build --manifest-path apps/desktop/native-rust/Cargo.toml --release --locked
~~~

Uruchomienie lokalne opisuje apps/desktop/native-rust/README.md. Nie zastępuj istniejącego Tauri binarką z katalogu target bez odrębnej akceptacji. Wersja crate, lockfile, toolchain i konfiguracja release muszą być zgodne z Windows workflow.

## 5. Kontrakty backendu i odporność sieciowa

Każdy endpoint powinien określać metodę, parametry, limity, schemat odpowiedzi, statusy błędów, cache, wymagany poziom dostępu i zasady logowania. Zmiany niekompatybilne wymagają wersjonowania albo okresu kompatybilności wstecznej.

### Zasady obowiązkowe

1. Waliduj wszystkie parametry na serwerze (typ, długość, zakres, enum, UUID/ticker/region).
2. Używaj zapytań parametryzowanych i limitów paginacji; nie pobieraj całych tabel do pamięci.
3. Każdy request zewnętrzny ma timeout połączenia i całkowity timeout, limit rozmiaru odpowiedzi i limit współbieżności.
4. Retry tylko dla błędów przejściowych, z exponential backoff + jitter, uwzględnieniem Retry-After. Nie ponawiaj bezwarunkowo mutacji.
5. Operacje mutujące mają klucz idempotencji albo deterministyczne zabezpieczenie przed powtórzeniem.
6. Klient anuluje zastąpione zapytania i odrzuca odpowiedź z nieaktualnym request ID.
7. Cache ma limit rozmiaru, TTL, invalidację i regułę źródła. Nie cache’uj chronionych odpowiedzi w PWA.
8. Nie loguj tokenów, kluczy, pełnych query z wrażliwymi danymi ani prywatnych payloadów.
9. Błędy zwracają stabilny kod maszynowy i bezpieczny komunikat; stack trace pozostaje po stronie logów serwera.
10. 429 ma zawierać Retry-After; 5xx nie może być prezentowany jako pusty, prawidłowy wynik.

### Kontrakt statusów

| Status | Znaczenie w kliencie | Działanie |
| --- | --- | --- |
| 400 / 422 | Błąd parametrów lub walidacji | Pokaż konkretną wskazówkę; nie retry automatycznie |
| 401 | Brak/wygaśnięcie sesji (API chronione) | Ponowna autoryzacja w przeglądarce/server flow |
| 403 | Brak uprawnienia lub blokada origin | Pokaż odmowę; nie próbuj obchodzić |
| 404 | Brak rekordu/endpointu | Pokaż stan „nie znaleziono” |
| 409 | Konflikt wersji lub unikalności | Odśwież i poproś o ponowne potwierdzenie |
| 429 | Limit klienta/dostawcy | Zablokuj ponowienie do Retry-After |
| 502 / 503 / 504 | Dostawca, backend lub timeout niedostępny | Pokaż „tymczasowo niedostępne”; zachowaj poprzedni widok |
| Nieprawidłowy JSON / zbyt duża odpowiedź | Kontrakt lub provider niezgodny | Odrzuć całą odpowiedź, zapisz korelację, nie renderuj częściowego payloadu |

## 6. Macierz awarii — aplikacja desktopowa

| Zdarzenie | Wymagane zachowanie | Test odbioru |
| --- | --- | --- |
| Brak internetu / DNS | UI pozostaje responsywny; komunikat offline; zapisane lokalne rekordy dostępne | Odłącz sieć podczas zapytania i na starcie |
| TLS / certyfikat błędny | Połączenie odrzucone; żadnego fallbacku do HTTP dla zdalnego hosta | Serwer z nieprawidłowym certyfikatem |
| Backend zwraca redirect | Nie podążaj za przekierowaniem do innego originu; pokaż jawny komunikat blokady | Lokalny backend zwracający 301/302 na osobny listener; potwierdź brak drugiego połączenia |
| Timeout / backend 5xx | Anuluj/spraw, zachowaj ostatni poprawny widok i zaoferuj Retry | Mock 504 i 503 |
| 401 / 403 | Czytelny brak autoryzacji/uprawnień, bez nieskończonych ponowień | Kontrakt API z mockiem |
| 404 / usunięty rekord | Stan „rekord nie istnieje”; usuń martwy link po odświeżeniu | Otwórz rekord usunięty z API |
| 409 / konflikt | Odśwież dane, pokaż konflikt i nie nadpisuj lokalnie | Symuluj conflict response |
| 422 / filtr poza enum | Zachowaj formularz, wskaż niepoprawne pole | Test granicznych parametrów |
| 429 | Countdown / informacja o Retry-After; nie wykonuj burzy retry | Odpowiedź 429 z Retry-After |
| Nieprawidłowy JSON / body > 2 MiB | Odrzuć odpowiedź i pokaż błąd integralności/rozmiaru | Uszkodzony i duży payload |
| Zmiana filtra podczas requestu | Abort starego taska i ignorowanie stale request ID | Dwa requesty w odwrotnej kolejności odpowiedzi |
| Zmiana backendu | Anuluj wszystkie taski, wyczyść dane zależne od poprzedniego serwera i zweryfikuj nowy adres | Zmień host przy aktywnym request |
| Tokio runtime niedostępny | Bez panic; kontrolowany komunikat | Wstrzyknięty błąd inicjalizacji runtime |
| Uszkodzony config | Bez nadpisywania starego pliku; ustawienia z bezpiecznym domyślnym stanem | Malformed config file |
| Brak uprawnień do katalogu | Zachowaj aplikację w trybie ograniczonym, wyjaśnij brak zapisu | Katalog tylko do odczytu |
| Dysk pełny / atomic replace nieudany | Nie utracaj poprzedniego pliku; nie potwierdzaj zapisu | Symulowany błąd zapisu/tempfile persist |
| JSON zapisów uszkodzony / obca wersja / plik rosnący podczas odczytu | Tryb read-only, nie usuwaj i nie migruj automatycznie; limit musi działać na rzeczywistym strumieniu, a nie tylko na metadanych | Pusty JSON, malformed JSON, invalid UTF-8, nieznana wersja, oversized metadata oraz reader, który stale dostarcza dane po przekroczeniu 512 KiB; oryginalny plik pozostaje niezmieniony |
| Import pusty / zły / zbyt duży / duplikaty | Waliduj cały plik, raportuj pominięcia, brak częściowego zapisu | Pliki 0 B, >512 KiB, duplikaty, nieprawidłowy typ |
| Import przekracza 500 rekordów | Odrzuć całą zmianę; zachowaj poprzedni store | Store na limicie + 1 rekord |
| Zamknięcie okna w trakcie requestu | Żaden task nie może zapisać wyniku do już zamkniętego UI | Ręczny test zamknięcia w różnych ekranach |
| HiDPI / zmiana DPI / wielkość okna | Brak uciętych paneli, zachowane proporcje i scroll | 100/125/150/200%, różne rozdzielczości |
| Crash / panic | Kontrolowany restart/komunikat; dane zapisywane atomowo; brak uszkodzenia store | Fault injection, test restartu |
| Instalacja/aktualizacja/deinstalacja | Nie usuwa user data bez zgody; stare wydanie dostępne jako rollback | Czysta VM Windows, upgrade, uninstall, reinstall |

## 7. Macierz awarii — strona statyczna i PWA

| Zdarzenie | Wymagane zachowanie | Test odbioru |
| --- | --- | --- |
| Snapshot HTTP 404 / 500 / offline | Pokaż status unavailable, nie udawaj zera jako wyniku live | Mock fetch fail |
| Snapshot ma zły schemaVersion lub brak tablic | Odrzuć cały snapshot, bez renderowania mieszanych danych | JSON z brakującym polem |
| CDN MapLibre niedostępny | Dashboard i nawigacja działają, mapa pokazuje samodzielny komunikat | Zablokuj CDN |
| Map tiles niedostępne | Mapa pokazuje błąd/atrybucję, reszta UI działa | Wyłącz sieć po ładowaniu |
| Service Worker instalowany offline | Niekompletny app shell lub niedostępny Cache Storage odrzuca instalację workera; strona pozostaje dostępna online. Przy aktualizacji poprzedni aktywny worker pozostaje w użyciu | Czysty profil offline i aktualizacja z wymuszonym błędem jednego assetu |
| Cache Storage quota / denied | Network response wraca normalnie, aplikacja działa online | Mock cache.put exception |
| Cache stary po wdrożeniu | Nowy cache key z SHA; nowy shell pobierany network-first | Dwa buildy i odświeżenie |
| Częściowy precache podczas aktualizacji | Nowy worker nie usuwa starego cache, dopóki każdy plik app shell i snapshot nie zostaną poprawnie zapisane i nie powstanie marker kompletności | Wymuś 404, timeout i Cache.put failure dla jednego zasobu, a następnie uruchom activate |
| Plik APP_SHELL usunięty | Walidator blokuje deploy z konkretną nazwą brakującego zasobu | Usuń plik w testowej gałęzi |
| API/auth/private request | Service Worker nie przechwytuje ani nie cache’uje | Request z Authorization, credentials include, /api/ |
| Odświeżenie trasy / 404 | Hash routes i jawny 404 fallback | Refresh na podstronie |
| Zmniejszona animacja / klawiatura | Reduced motion, focus ring, Escape, Tab, Enter działają | Test keyboard i prefers-reduced-motion |
| Mały ekran / zoom | Bez poziomego scrolla i zasłoniętych kontrolek | 320px, tablet, 200% zoom |
| XSS w nazwie/źródle | Treść renderowana przez escape/textContent; brak wykonywalnego HTML | Payload HTML zawierający znacznik obrazu z atrybutem onerror jako nazwa |
| CSV formula injection | Wartości neutralizowane przed eksportem | =, +, -, @, BOM, tabulatory i białe znaki; sprawdź też apostrofy i escapowanie cudzysłowów |

Service Worker ma działać jako optymalizacja, nigdy jako warunek działania strony. Nieudana operacja cache nie może zmienić udanego fetch() w błąd aplikacji. Zasoby third-party i tiles nie są częścią offline promise.

## 8. Backend, baza i worker — operacyjna macierz awarii

| Problem | Zabezpieczenie / procedura |
| --- | --- |
| PostgreSQL niedostępny | Readiness degraded, bounded retry, brak zapisu; publiczne statyczne zasoby nie zależą od DB |
| Migracja nie powiodła się | Stop release, zachowaj backup, sprawdź checksum/status, napraw przez nową migrację; nie edytuj historii |
| Connection pool wyczerpany | Limity pool, timeouty, metryki pool wait, paginacja i kontrola równoległości |
| Deadlock / serializacja | Krótkie transakcje, retry wyłącznie dla określonych SQLSTATE i tylko operacji idempotentnych |
| Worker powtórzył job | Idempotentny klucz źródło + external ID + wersja; transakcyjne checkpointy |
| API provider 429/5xx | Rate limit per źródło, backoff+jitter, circuit breaker, monitoring age-of-data; anuluj body odpowiedzi, które jest odrzucane, i nie trzymaj otwartych strumieni podczas retry |
| SEC User-Agent nie skonfigurowany | Provider health configured=false; API zwraca jawny stan niedostępności |
| SEC limit / wiele instancji | Wspólny limiter lub zewnętrzny coordinator; lokalny limiter pamięciowy nie wystarcza dla wielu replik |
| GG.deals quota exhausted | DB usage reservations, 429/Retry-After, brak pętli automatycznych |
| OAuth callback/DB error | Fail closed; żadnego tymczasowego przyznania roli |
| Role zmienione / konto suspended | Sprawdzaj stan i role po stronie API; klient nie jest źródłem autoryzacji |
| CSRF / obcy Origin | Weryfikuj Origin i Fetch Metadata dla mutacji; testuj brak i błędny Origin |
| CORS mismatch desktop | Allowlist konkretnych originów; CORS nie jest mechanizmem autoryzacji |
| SSRF / DNS rebinding | Dozwolone schematy/hosty, blokowanie prywatnych IP, rewalidacja redirectów i resolved IP dla crawlerów |
| API payload zbyt duży | Limit body, parser z ograniczeniem i jawne 413/502 |
| Snapshot exporter nie powiódł się | Nie publikuj pliku; zachowaj last-known-good snapshot i status export failure |
| Prawa do danych cofnięte | Zablokuj kolejną publikację, zidentyfikuj snapshoty i wykonaj kontrolowaną korektę/wycofanie |
| Logi zawierają sekret | Redakcja loggera, rotacja sekretu i incident runbook |

### Backup i odtwarzanie

Przed pierwszym publicznym wdrożeniem backendu należy:
- ustawić automatyczne kopie PostgreSQL oraz okres retencji;
- przećwiczyć odtworzenie do izolowanej bazy;
- udokumentować procedurę point-in-time recovery, jeśli operator hostingu ją wspiera;
- zmierzyć RPO/RTO zamiast wpisywać deklaratywne wartości;
- testować zgodność snapshotu publicznego z odtworzoną bazą;
- przechowywać konfigurację i sekrety poza backupem repozytorium.

Brak przetestowanego restore drill oznacza, że backup jest „skonfigurowany”, nie „potwierdzony”.

## 9. Bezpieczeństwo, prywatność i prawa do danych

### Wymagane kontrole

- Sekrety tylko w secret store hostingu/CI; nigdy NEXT_PUBLIC_*, site/, logi czy pliki instalatora.
- Osobne konta/role DB i minimalne uprawnienia dla runtime, worker i migracji.
- Zasada deny-by-default dla API moderacji.
- Weryfikacja uprawnień na serwerze przy każdej mutacji.
- Parametryzowane SQL, walidacja schematów i limity długości tablic/tekstów.
- Ochrona przed SSRF, XSS, SQL injection, CSRF, open redirect i path traversal.
- Security headers i CSP dopasowane do MapLibre, Auth.js i używanych CDN; nie dodawać unsafe-eval lub szerokiego wildcard bez analizy.
- Aktualizacje dependencies kontrolowane lockfilem; pinned GitHub Actions SHAs, minimalne permissions.
- SBOM i dependency/license/security review przed wydaniem.
- CSV export neutralizuje formuły arkusza.
- Publiczne dane mają evidence, datę, źródło i dozwolony zakres redystrybucji.
- Nie przechowuj surowej treści lub artworku, jeśli warunki źródła tego nie zezwalają.
- Logi nie zawierają OAuth tokenów, API key, pełnych URL z sekretami, prywatnych notatek ani dumpów rekordów.

### Szczególnie ważne dla GIA

IGDB jest używane jako wtórne źródło odkrywania, nie automatyczny autorytet. Wikidata i oficjalne witryny wymagają własnej polityki jakości. SEC EDGAR nie jest globalną bazą notowań. Dane z różnych metodologii, okresów, walut i zakresów nie mogą być porównywane bez ostrzeżenia. GG.deals udostępnia agregat cen official-retail w istniejącej integracji; nie należy przedstawiać go jako osobnych aktualnych ofert Steam/GOG/Epic. Nie używać partner-only Steam sales data bez właściwego dostępu.

## 10. Obserwowalność i diagnostyka

Każde żądanie backendu powinno otrzymać correlation/request ID. Logi serwera powinny rejestrować:
- endpoint, metodę, status, czas i request ID;
- źródło/provider i rodzaj joba, bez tajnych parametrów;
- czas w kolejce, retries, rate limit, timeout, liczbę rekordów;
- etap pipeline’u: fetched, normalized, staged, reviewed, published;
- liczbę rekordów pominiętych z powodu quality/rights checks.

Monitoring minimalny:
- uptime i latency p50/p95/p99 API;
- liczba 4xx/5xx, timeoutów, 429 i circuit-breaker state;
- DB pool wait, slow query, deadlock, migration status;
- worker queue age, failed jobs, retries, checkpoint lag;
- freshness snapshotu i liczba rekordów w poszczególnych stanach review;
- stan integracji źródeł i limity dostawców;
- desktop crash/installer failure raportowane z opt-in i bez danych prywatnych.

Health endpoint nie jest zamiennikiem monitoringu: odpowiada na ograniczone pytanie „czy zależność jest gotowa”, a nie „czy cały produkt jest poprawny”.

## 11. Testy — poziomy i obowiązkowe bramki

| Poziom | Co sprawdza | Obecny stan / brak |
| --- | --- | --- |
| Static validation | Schematy snapshotu, referencje plików, dokumentacja, manifest | Skrypty istnieją; należy rozszerzać tylko o realne inwarianty |
| Unit | Walidacja tickerów, URL, CSV, normalizacja, cache policy, limity | Część istnieje w Rust/Node; rozszerzać wraz z kodem |
| Contract/API | Request/response statusy i schematy endpointów | SEC tests + isolated API authorization guard tests (401 missing identity, 503 auth/session provider failure, inactive 403, CSRF 403, permission 403, no-store, no internal error leakage, lazy origin check) + static scan of all mutating route handlers; pełny OpenAPI/contract suite nadal brak |
| RBAC permission matrix | Każda rola dostaje wyłącznie jawnie przypisane uprawnienia; nieznana rola nie może podnieść uprawnień | Polityka wydzielona do czystego modułu; testy sprawdzają komplet 13 uprawnień dla pięciu ról, sumę ról i wartości sesji null/unknown/prototype-key; game-lineage korzysta z dedykowanego manage_lineage; bootstrap grant jest jednorazowy dla pierwszego aktywnego administratora, wspólnie blokowany z role/status mutations | Implemented; DB smoke test sprawdza drugie allowlisted ID i ponowny login po odebraniu roli; CI aktualnego SHA do potwierdzenia |
| DB integration | Migracje, indeksy, transakcje, rights gates, rollback | PostGIS smoke suite istnieje; obejmuje także ponawiane logowanie OAuth bez ponownego bootstrap admina; utrzymywać na każdej zmianie DB |
| Worker network contract | Content-Length i stream byte cap, fatal UTF-8/JSON, 429/5xx bounded retry, czyszczenie odpowiedzi odrzuconych | IGDB: limit 2 MiB w trakcie odczytu strumienia, Content-Length jako early reject, fatal UTF-8, anulowanie 4xx/429/5xx oraz testy transient 429 i 3x 503; awarie/crash po page commit i recovery run checkpoint wymagają dalszych testów fault-injection |
| Browser E2E — statyczny workspace Pages | Zaobserwowanie rzeczywistego DOM, routingu hash, search, mobile nav, filtrów URL, sortowania/CSV, pustych danych, a11y i offline behavior | Dodano Playwright 1.66.1 + Chromium suite (18 modułów, overview/about, generated logo, search/keyboard, skip link, reduced motion, mobile overflow, filters, sortowanie/CSV formula injection, invalid snapshot, table XSS, stale timestamp, axe WCAG 2.2 AA i offline Service Worker) | Implemented; nowy test axe i rozszerzone E2E wymagają zielonego CI na aktualnym SHA |
| Desktop UI / local-storage tests | Nawigacja, accessibility tree, request cancellation, save/import, settings i awarie plików | Rust unit tests obejmują config TOML i Saved JSON; AccessKit/egui_kittest sprawdza widoczne etykiety wszystkich ekranów; testuje się bounded stream reader, atomic replacement i preserved file on parse/version errors | Brakuje pełnych Windows VM tests dla install/upgrade/rollback, real mouse/keyboard flows, HiDPI i procesu zamykania w trakcie requestu |
| Accessibility | Keyboard, screen reader, contrast, zoom, reduced motion | Dodano axe-core 4.14.1 z tagami WCAG 2.2 AA dla overview, developers i data sources; Chromium checks obejmują skip-to-content, search/menu keyboard, reduced motion i mobile viewport. Manual screen reader, 200% zoom, Windows high contrast i real assistive technology review nadal wymagane |
| PWA fault injection | Offline, cache quota, stale cache, invalid snapshot, CDN fail | Runtime suite pokrywa deterministyczne awarie Cache Storage, precache, marker i snapshot; browser-default `credentials=include` jest dozwolone wyłącznie dla nawigacji i jawnej allowlisty APP_SHELL; inne credentialed fetch oraz API pozostają poza cache; Chromium E2E weryfikuje prawdziwy worker | Implemented in code; wynik najnowszego Chromium CI wymagany przed merge |
| Browser snapshot reader | Nagłówek Content-Length, streaming cap 10 MiB, fatal UTF-8, arrayBuffer fallback | VM helper tests sprawdzają byte cap i fatal UTF-8; Chromium E2E weryfikuje obsługę invalid schema i stale UI. Pozostaje real-browser stream test dla >10 MiB, malformed UTF-8 i abort stream |
| Public map coordinates | Odrzucanie null/undefined/pustych i poza zakresem współrzędnych; role muszą mieć typ tablicy | Testy VM sprawdzają puste pola, granice ±180/±90, (0,0) i zapis liczbowy jako string; Pages CI aktualnego SHA do potwierdzenia |
| Static CSV export | Neutralizacja prefiksów formuł po whitespace/BOM przed cudzysłowieniem CSV | Testy helpera obejmują =, +, -, @, tab, BOM i zwykły tekst; Pages CI aktualnego SHA do potwierdzenia |
| Public source URLs | Część read-modeli używała `safePublicUrl(url) ?? rawUrl`, więc invalid scheme mogła wrócić do publicznego API po nieudanej walidacji | Usunięto fallback do surowego URL; nieprawidłowe schematy zwracają null, valid HTTP(S) traci credentials/query/fragment; typy odzwierciedlają nullable URL | Implemented; testy mock read-modeli dla award/news/release oraz credentials/query stripping dodane; CI aktualnego SHA do potwierdzenia |
| Snapshot freshness | Kontrakt przechowywał generatedAt, ale UI nie oznaczał starych danych ani timestampu z przyszłości | Loader zachowuje generatedAt tylko w trybie published; overview oznacza snapshot jako stale po 90 minutach, przyszły czas >5 min jako clock mismatch, a status przełącza się automatycznie po upływie progu | Implemented; testy granic czasu i walidator strony dodane; CI aktualnego SHA do potwierdzenia |
| Install acceptance | Clean install, upgrade, downgrade policy, uninstall, retained user data | Brak testów Windows VM |
| Load/performance | API throughput, DB pool, memory, CPU, first render, startup | Brak wartości bazowych i pomiarów porównawczych |
| Security | Dependency scan, secret scan, authz regression, SSRF, XSS, CSRF | Authz guard has unit tests for 401/403/503 order, sanitized no-store provider failure and no internal diagnostics; DB smoke verifies pending roles, suspended accounts, append-only audit and bootstrap cannot regrant admin; request-origin exact Origin/Sec-Fetch-Site tests exist; dependency/secret scans and SSRF route audit remain release work |

**Gating dla PR:**
1. formatowanie, lint i typecheck;
2. unit tests;
3. docs/app/site validators;
4. DB migration + smoke rollback suite;
5. build produkcyjny web;
6. Rust fmt/test/Clippy/build na Windows;
7. Pages artifact build i PWA runtime tests;
8. sprawdzenie uprawnień, sekretów i lockfile zmian.

**Gating dla release:**
- zielone wszystkie PR gates;
- ręczne smoke testy backendu i desktopu;
- test instalatora na czystym Windows 10/11 x64 VM;
- sprawdzony rollback i pozostawienie user data;
- aktualna dokumentacja release i znanych ograniczeń;
- brak nierozwiązanych P0/P1.

## 12. Wydanie, migracje i rollback

### Backend i baza
1. Wykonaj backup i sprawdź jego odtwarzalność.
2. Wprowadź zmianę schema w trybie expand-contract: najpierw kompatybilna kolumna/tabela, potem aplikacja, później ewentualne usunięcie.
3. Deploy kodu, zastosuj migracje, sprawdź migration checksums i health.
4. Uruchom read-only smoke tests, potem kontrolowane joby.
5. Nie publikuj snapshotu, dopóki rights gate i walidacja nie przejdą.
6. Przy błędzie zatrzymaj ingestion/publication, zachowaj ostatni dobry snapshot i odtwórz z backupu albo wykonaj forward-fix przez nową migrację.

### GitHub Pages
1. Zbuduj pliki wyłącznie z site/.
2. Skopiuj logo z oficjalnego pliku repo.
3. Nadaj unikalny cache ID per commit.
4. Zweryfikuj local refs, schemat JSON, Service Worker, PWA i JS syntax.
5. Uruchom testy offline/cache/error.
6. Upload artifact; deploy tylko po bramkach.
7. W razie złego snapshotu lub bundle'u wdroż poprzedni znany dobry artifact/commit. Nie publikuj częściowego eksportu.

### Desktop
1. Pozostaw Tauri v0.4.0 jako aktualne wydanie.
2. Natywny Rust testuj i publikuj jako artefakt prerelease/test, nie jako produkcyjny link.
3. Odbierz parytet funkcjonalny i testy Windows.
4. Dopiero po akceptacji utwórz nowy tag i release z sumą SHA256, instrukcją aktualizacji, znanymi ograniczeniami i rollback release.
5. Użytkownikowe zapisy muszą przetrwać upgrade; migracja storage musi być wersjonowana i możliwa do odzyskania.
6. Nie usuwaj Tauri i starego formatu zapisów w tym samym wydaniu, które po raz pierwszy przełącza na Rust.

## 13. Roadmapa hardeningu — priorytety i kryteria zamknięcia

| Priorytet | Zadanie | Kryterium zamknięcia |
| --- | --- | --- |
| P0 | Zielone Pages validator + runtime tests | CI potwierdza app shell, cache SHA, offline i błędy Cache Storage |
| P0 | Zielone Rust fmt/test/Clippy/build | Windows job przechodzi wszystkie kroki, bez wyciszenia ostrzeżeń |
| P0 | Kontrakt API i błędów desktopowych | Testy 400/401/403/404/409/422/429/5xx/timeout/body limit |
| P0 | Tauri pozostaje wydaniem | Brak niezamierzonego przełączenia release URL/installer |
| P1 | Testy E2E web/desktop | Playwright smoke krytycznych ścieżek i UI automation |
| P1 | Auth/CSRF/CORS/role security tests | Każdy chroniony route ma pozytywne i negatywne testy permission |
| P1 | Snapshot exporter i rollback | Eksport atomowy, schema, rights gate, last-good fallback |
| P1 | Backups/restore drill | Zapisane mierzone RPO/RTO i odtworzenie testowe |
| P1 | Crash/error reporting i redacted logs | Korelacja requestów, diagnostyka bez sekretów |
| P1 | Installer acceptance | Clean install/upgrade/uninstall na Windows 10/11 x64 |
| P1 | Accessibility i HiDPI | Ręczny keyboard/screen-reader/zoom test i raport |
| P2 | Performance baseline | Porównanie Tauri vs Rust w tych samych warunkach i zapis wyników |
| P2 | Pozostałe moduły Rust | Parytet z mapą modułów produktu przed cutover |
| P2 | Supply-chain hardening | SBOM, dependency review, podpis/aktualizacje i incident runbook |

Zadania oznacza się jako ukończone dopiero po dołączeniu testu lub odnośnika do runu CI i spełnieniu kryterium. Status „implemented” oddziela się od „tested” i „accepted”.

## 14. Aktualny stan projektu — 31 grudnia 2026

### Potwierdzone w repozytorium
- Pages jest osobnym statycznym produktem z pustym, jawnie oznaczonym snapshotem preview.
- Desktop Tauri v0.4.0 pozostaje obecnym wydaniem produkcyjnym.
- Native Rust ma osobny crate, asynchroniczny API client, katalogi, profile, zapisy lokalne, ceny official-retail i widok SEC EDGAR.
- SEC EDGAR ma własny endpoint serwerowy i testy; dane nie są zapisywane do canonical DB. Testy obejmują także 403, niepoprawny JSON/UTF-8, transient 503 retry, trwały 429/5xx z limitem trzech prób i bez ujawniania treści upstream.
- Backend utrzymuje role, OAuth, evidence/rights workflows oraz bazę.
- Service Worker cache’uje wyłącznie publiczne same-origin pliki; testy PWA są dodawane w PR.

### Jeszcze nieodebrane / niepotwierdzone
- Finalne Windows cargo fmt, cargo test, clippy -D warnings, native release build i NSIS installer na najnowszym commicie.
- Pełny parytet modułów desktopowych.
- Automatyczny end-to-end import starego localStorage Tauri; obecna ścieżka opiera się na eksporcie JSON i ręcznym imporcie.
- Pełne UI/E2E/accessibility testy, installer upgrade/uninstall, signing/auto-update.
- Zmierzone zużycie RAM/CPU i czas startu.
- Produkcyjne hostowanie API/DB/worker, backup/restore drills i publiczny snapshot exporter — wymagają osobnego wdrożenia i konfiguracji operatora.
- Pełny publiczny katalog danych: obecny snapshot pozostaje pustym preview i nie wolno go zapełniać fikcyjnymi rekordami.

Nie wolno opisywać tych punktów jako gotowych, dopóki nie przejdą odpowiednich testów i akceptacji.

## 15. Runbook incydentu

1. **Wykryj i sklasyfikuj:** strona, desktop, API, DB, worker, provider, publikacja danych.
2. **Ogranicz wpływ:** zatrzymaj wadliwy job/publikację/endpoint; nie wykonuj masowych retry.
3. **Zachowaj dowody:** request IDs, timestamp, commit SHA, workflow run, migration status; usuń sekrety z materiału.
4. **Przywróć usługę:** rollback znanego dobrego artifactu albo forward-fix; przy DB wykonaj zatwierdzoną procedurę backup/restore.
5. **Zweryfikuj:** zdrowie systemu, rights status, testy smoke, snapshot i logi.
6. **Zamknij incydent:** przyczyna źródłowa, zakres danych, wpływ, poprawka, regresja w testach i dokumentacji.

Incydent związany z wyciekiem sekretów, prywatnych danych lub publikacją danych bez praw wymaga natychmiastowego odcięcia publikacji, rotacji sekretów i osobnej oceny zakresu naruszenia.

## 16. Utrzymanie dokumentacji

Każda funkcja dodana do produktu powinna aktualizować:
- kontrakt API i walidację parametrów;
- schemat danych/migrację, jeśli dotyczy;
- politykę źródła, evidence i prawa do redystrybucji;
- testy pozytywne, negatywne i awaryjne;
- status implementacji;
- instrukcję uruchomienia, konfiguracji i diagnozy;
- changelog i release notes dla zmian użytkownika.

Ten dokument jest mapą procesu i kryteriów. Specyfikacja produktu, ADR, dokumenty poszczególnych integracji oraz testy pozostają szczegółowymi źródłami prawdy dla własnych obszarów.


### Dodatkowy warunek wdrożeniowy — rate-limit IP

Limit GG.deals nie może ufać nagłówkom IP od dowolnego klienta. Domyślna konfiguracja używa wspólnego globalnego kubełka, gdy nie ma zweryfikowanego IP. Nagłówek `GIA_TRUSTED_CLIENT_IP_HEADER` można ustawić tylko wtedy, gdy reverse proxy nadpisuje wskazany nagłówek i blokuje bezpośredni dostęp do originu. W środowisku wieloinstancyjnym trzeba dodatkowo zweryfikować współdzielony stan rezerwacji i spójność limitu między replikami.

## 17. Wyniki audytu repozytorium — 31 grudnia 2026

Ta sekcja rozdziela trzy stany: **implemented** (kod istnieje), **tested** (konkretny test CI przeszedł dla wskazanego SHA) i **accepted** (funkcja przeszła odbiór produktu lub instalatora na docelowym środowisku). Sam checkbox w checklistach nie oznacza automatycznie stanu accepted.

### Potwierdzone poprawki w PR #19

| Obszar | Znaleziony problem | Wprowadzona poprawka | Dowód / stan |
| --- | --- | --- | --- |
| Bounded JSON | Reguła Content-Length używała błędnie escapowanego wzorca cyfr, więc nagłówek mógł nie odrzucać zbyt dużych odpowiedzi | Poprawiony wzorzec, trim nagłówka i test limitu z zerami wiodącymi | Web checks zielone na 92a2091 i późniejszych commitach przed zmianą Pages |
| SEC tests | Node uruchamiał testy poza Next.js, więc alias @/lib/... nie był rozwiązywany | Import względny do bounded-json.ts | Web checks zielone na 92a2091 |
| Daty w DB | toDateOnly odrzucało tekstowe daty PostgreSQL przez podwójnie escapowany regex | normalizeDateOnly z kontrolą kalendarza i testami poprawnych/niepoprawnych dat | Web i DB/PostGIS checks zielone na 6597bf4 przed nowszymi zmianami Pages |
| Konfiguracja Rust | Niepoprawny TOML był cicho zastępowany pustą konfiguracją, a fs::write nadpisywał plik bez bezpiecznej zamiany | Jawny błąd odczytu, limit 16 KiB, zapis tymczasowy + sync_all + atomowe persist, testy zachowania starego pliku | Implemented w 6597bf4; Windows CI dla tego kodu nie został jeszcze potwierdzony |
| Clippy Rust | Martwe typy/metody oraz nieosiągalny fallback widoku zatrzymywały -D warnings | Usunięto martwy klient finansowy z Rust i nieosiągalny placeholder; backendowy endpoint finansowy pozostał | Kod poprawiony w db7c15a; wymagany nowy Windows Clippy run |
| Windows CI | Diagnostyczny formatter modyfikował checkout po cargo fmt --check, a Clippy był uruchamiany powtórnie | Usunięto mutujące kroki diagnostyczne; pozostał jeden formatter check i jedno Clippy z -D warnings | Workflow uproszczony w c286649; wymagany nowy Windows run |
| Pages/PWA — walidacja snapshotu | Service Worker zapisywał dowolny HTTP 200 snapshot do cache bez sprawdzenia schematu i rozmiaru | Walidacja JSON, schematu, kompletności tablic, trybu publikacji i limitu 10 MiB przed cache; niepoprawna odpowiedź wraca do last-known-good | Testy runtime w PR #19 obejmują limity, UTF-8, niepoprawny snapshot i fallback; CI musi przejść na aktualnym HEAD |
| Pages/PWA — aktualizacja cache | Aktywacja nowego Service Workera mogła przejąć kontrolę i usunąć stare cache po częściowym precache; nieudany cache mógł też zajmować miejsce | Instalacja nowego workera jest odrzucana, jeśli dowolny zasób app shell/snapshot nie został poprawnie pobrany, zwalidowany i zapisany; usuwany jest wyłącznie niekompletny cache aktualnej próby, a marker kompletności jest wymagany do czyszczenia starych cache | Testy awarii zasobu, Cache Storage quota, uszkodzonego snapshotu, cleanupu bieżącego cache i zachowania starego cache dodane; CI Pages na aktualnym HEAD jest bramką merge |
| Native Rust icon | Natywny shell używał domyślnej ikony egui i tekstowego znaku G/A | Wspólny generator RGBA z pinem i mapą, wielorozdzielcze ICO oraz zasób Windows osadzany przez build.rs; ten sam RGBA jest używany w eframe i sidebarze | Implemented w fcaacf / 4ed5; Windows CI musi potwierdzić resource compilation i release EXE |
| Native API redirects | Automatyczne przekierowania mogły wyprowadzić klienta poza skonfigurowany origin; test nie rozróżniał redirect od awarii sieci | Policy::none(), jawny komunikat przez error.is_redirect() i test z drugim lokalnym listenerem potwierdzającym brak połączenia | Kod w 10c8; wymagany zielony Windows cargo test na aktualnym HEAD |

### Stan testów — nie mieszać SHA

- Na wcześniejszym commicie c286649 przeszły: web lint, typecheck, production build, PostgreSQL/PostGIS migrations i dwa smoke testy, walidacja dokumentacji oraz Pages static-site runtime tests.
- Na commicie 862e475 Pages runtime suite zgłosiła dwa błędy test harnessu, bo VM nie udostępniał TextDecoder; nie był to dowód, że poprawny cache został nadpisany przez aplikację. Dodano TextDecoder do kontekstu testowego w 994899c.
- Każdy nowy commit gałęzi PR #19 uruchamia własne workflow; poprzedni zielony run nie zatwierdza późniejszych plików. Przed scaleniem sprawdź wynik Pages, web/PostGIS, documentation-checks i Windows desktop app na aktualnym HEAD.
- Windows acceptance obejmuje oddzielnie cargo fmt --check, cargo test --locked, cargo clippy --all-targets --locked -- -D warnings, release build oraz build NSIS. Samo przejście testów jednostkowych nie oznacza poprawnego instalatora ani zasobu PE.
- Generator ikony native Rust oraz wpis PE są implemented; wymagane pozostaje potwierdzenie na Windows runnerze i inspekcja ikony w gotowym EXE.
- Produkcyjny Tauri v0.4.0 pozostaje obecnym wydaniem. PR #19 nie przełącza kanału wydania i nie zmienia main.

### Publiczny snapshot i harmonogram

Szczegółowy kontrakt 18 modułów, mapowanie do read-modeli, bramki rights/attribution, dedykowany endpoint, limity, LKG i workflow 30-minutowy opisuje [PUBLIC_SNAPSHOT_EXPORT.md](PUBLIC_SNAPSHOT_EXPORT.md). Eksporter oraz cron pozostają niewdrożone; nie uruchamiać ich przed zamknięciem braków atrybucji i semantyki sekcji.

### Dodatkowe ustalenia audytu strony — statyczny workspace

| Obszar | Problem | Poprawka | Status |
| --- | --- | --- | --- |
| Mapa / współrzędne i atrybucja | Number(null) i Number("") zwracają zero, a frontend nie egzekwował sourceAttribution mimo że kontrakt backendu zwraca sourceName, sourceAttribution i attributionRequired | Wspólny walidator wymaga obecności współrzędnych, odrzuca puste pola i zakresy poza WGS84; punkt jest pomijany, jeżeli wymagana atrybucja jest pusta; popup wyświetla nazwę i tekst atrybucji przez textContent | Implemented; testy granicznych współrzędnych, wymogu atrybucji i bezpiecznego DOM dodane; aktualny Pages CI oczekuje na potwierdzenie |
| Eksport CSV | Komórki były cytowane, ale nie neutralizowano prefiksów, które arkusz może interpretować jako formułę | Dodano neutralizację dla =, +, -, @ także po białych znakach i BOM, przed escapowaniem cudzysłowów | Implemented; testy helpera dodane, aktualny Pages CI oczekuje na potwierdzenie |
| Renderowanie map popup | Nazwy i lokalizacja pochodzą ze snapshotu i nie powinny trafiać jako HTML | Popup budowany przez DOM i textContent, zamiast wstrzykiwania HTML; tabela używa escapeHtml | Confirmed in code and statically enforced; potrzebny real-browser E2E z payloadem XSS |

### Znane ryzyka, które nadal wymagają pracy

1. **Snapshot publiczny:** brak backendowego eksportera i harmonogramu odświeżania co 30 minut. UI pokazuje czas publikacji dla przyszłego `mode=published`, ale nie tworzy ani nie pobiera snapshotu. Obecny snapshot jest pustym static-preview; nie zastępuj go sztucznymi rekordami.
2. **Windows release:** brak potwierdzonego clean install / upgrade / uninstall, testów HiDPI, podpisywania oraz pomiarów porównawczych Tauri vs Rust.
3. **UI/E2E:** brakuje pełnych testów przeglądarkowych i automatyzacji interfejsu desktopowego; unit tests nie obejmują nawigacji z klawiatury, czytników ekranu i realnych błędów okien/dialogów.
4. **Operacje produkcyjne:** repozytorium zawiera migracje i smoke tests, lecz samo nie dowodzi, że środowisko hostingu ma backup, monitoring, restore drill, alerty i przetestowany rollback.
5. **SEC:** limit żądań w pamięci pojedynczej instancji nie wystarcza do globalnego limitowania w środowisku wieloreplikowym; przed skalowaniem wymagany jest współdzielony limiter lub pojedyncza kontrolowana kolejka egress.
6. **Otwarte PR-y:** PR #17 (ikona i skrót Tauri), #18 (SEC) i #19 (migracja Rust) częściowo dotyczą obszaru desktop. PR #19 ma już oddzielny generator ikony native Rust, ale nie zastępuje testów ikony Tauri i hooka NSIS z PR #17. Przed scaleniem należy ustalić kolejność, zintegrować zmiany i ponownie uruchomić cały zestaw CI. Nie scalać na podstawie samego zielonego joba z innego PR.

## 18. Publiczny snapshot Pages — docelowe odświeżanie co 30 minut

**Stan: niezaimplementowane.** Repozytorium ma walidację, artefakt Pages, Service Worker i jawny plik preview, ale pages.yml nie ma schedule/cron i nie ma jeszcze bezpiecznego eksportera zatwierdzonych rekordów. Poniższe kroki są planem, a nie opisem obecnego działania.

### Docelowy kontrakt snapshotu

- schemaVersion: 1 pozostaje wersją kontraktu do czasu celowej, testowanej migracji.
- mode: static-preview oznacza plik ręczny/preview; generatedAt może być null.
- mode: published oznacza atomowy eksport z backendu; wymaga poprawnego generatedAt w UTC.
- Wymagane tablice: organizations, games, countries, cities, mapLocations, sources, activity.
- Tylko jawnie allowlistowane pola publiczne. Nie eksportuj identyfikatorów kont, e-maili, ról moderatorów, notatek review, wewnętrznych ID operacyjnych, prywatnych URL ani surowego payloadu źródła.
- Rekord może być eksportowany tylko wtedy, gdy jego pola mają zatwierdzone evidence, rights_status=allowed, źródło zezwala na redystrybucję i spełniono wymagania atrybucji. Dla lokalizacji wymagane są reguły publiczności, dokładności i praw do mapowania.
- Limit 10 MiB musi obowiązywać na wejściu, w walidatorze, w Service Workerze oraz przed deployem. Dla większych danych należy uzgodnić paginację lub kompresję/zmianę formatu, a nie podnosić limit bez pomiarów.

### Kolejność wdrożenia

1. Dodać read-only endpoint eksportu w Next.js, wykonywany w spójnej transakcji/snapshotcie DB, z ograniczonym timeoutem, maksymalną liczbą rekordów, limitem bajtów, logowaniem request ID i fail-closed rights gate.
2. Zabezpieczyć eksport dedykowanym sekretem GitHub Actions lub prywatnym job runnerem. Token nie może być NEXT_PUBLIC_*, umieszczony w site/, artefakcie ani logach. Nie używać tokenu administratora moderacji.
3. Dodać testy kontraktu endpointu: poprawny eksport, brak DB, nieważny sekret, brak rights, brak atrybucji, duży payload, timeout, błąd SQL, niepoprawny rekord.
4. Dodać walidację snapshotu w Python i browser-side loader oraz testy Service Workera. Snapshot należy pobrać do pliku tymczasowego, zweryfikować schemat/rozmiar/prawa, a dopiero potem atomowo zastąpić plik w artefakcie.
5. Dopiero po spełnieniu powyższego dodać pages.yml z schedule: cron */30 * * * * (GitHub Actions używa UTC i może opóźniać harmonogram), workflow_dispatch i manualnym podglądem.
6. Gdy API jest niedostępne, zwraca błędny schema lub prawa nie przechodzą walidacji, job ma przerwać publikację i zachować ostatnią dobrą wersję; nie może publikować pustej tablicy jako świeżych danych.
7. W UI pokazać ostatnio wygenerowano, wiek snapshotu i status stale/preview. Nie używać słowa live dla statycznego snapshotu.
8. Odbiór: trzy kolejne udane odświeżenia, test błędu pomiędzy nimi, potwierdzenie, że poprzedni snapshot pozostaje dostępny, oraz ręczna inspekcja publicznego artefaktu pod kątem prywatnych pól i praw do danych.

**Ważne:** harmonogram co 30 minut oznacza próbę regeneracji snapshotu, a nie gwarancję, że każde źródło publikuje nowe dane w takim interwale. Częstotliwość i świeżość danych źródłowych muszą być prezentowane oddzielnie.

## 19. Rozszerzone kryteria odbioru przed wydaniem

### Backend i baza
- [ ] Sekrety produkcyjne skonfigurowane w hostingu, odseparowane od Pages i desktopa; wykonany test rotacji sekretu.
- [ ] Backup automatyczny, retencja, zaszyfrowanie i udany restore drill do izolowanej bazy; zmierzone RPO/RTO.
- [ ] Migracje przetestowane na pustej bazie i kopii danych o realistycznym rozmiarze; rollback/forward-fix opisany.
- [ ] Testy uprawnień: anonymous, pending, suspended, role allowed, role denied, stale session, cross-origin, missing Origin/Fetch Metadata.
- [ ] Limity, timeouty, rozmiar body i Retry-After sprawdzone dla każdej integracji; logi nie zawierają sekretów.
- [ ] Worker: idempotencja, duplicate delivery, retry/backoff, rate-limit, checkpoint resume, dead-letter i zatrzymanie joba.
- [ ] Monitoring uptime, latency p95, 4xx/5xx, DB pool, job freshness, provider quotas i alarmów.

### GitHub Pages/PWA
- [ ] snapshot.json przechodzi ten sam kontrakt w Python, JS i Service Workerze.
- [ ] Zły HTTP 200, 404, 5xx, brak sieci, body >10 MiB, nieprawidłowy UTF-8/JSON, brak pola i nieznany schemaVersion nie zastępują last-known-good.
- [ ] Cache Storage quota, blokada zapisu, pierwsza instalacja offline i aktualizacja cache są testowane.
- [ ] API, Auth, POST, cookies i third-party assets pozostają poza cache.
- [ ] XSS, linki, CSV formula injection, klawiatura, focus, reduced-motion, 320 px/200% zoom mają testy.
- [ ] Publiczny snapshot został ręcznie sprawdzony pod kątem praw, danych prywatnych, atrybucji oraz dat i freshness.

### Windows desktop
- [ ] cargo fmt --check, cargo test --locked, cargo clippy --all-targets --locked -- -D warnings, cargo build --release --locked przechodzą na najnowszym SHA Windows.
- [ ] Tauri installer przechodzi build obok binarki Rust; artefakty mają SHA-256 i wersję.
- [ ] Inspekcja zasobu PE potwierdza wielorozdzielczą ikonę aplikacji, a test na czystym Windows potwierdza ikonę paska zadań, skrótu, instalatora i deinstalatora.
- [ ] Clean install, upgrade z Tauri, import zapisów, rollback, uninstall/reinstall są wykonane na czystej VM Windows 10/11 x64.
- [ ] Testy błędów: DNS, offline, timeout, 401/403/404/409/429/5xx, uszkodzony JSON, zbyt duży body, zmiana backendu podczas requestu, uszkodzony config/store, brak miejsca na dysku.
- [ ] HiDPI 100/125/150/200%, różne rozdzielczości, klawiatura, czytnik ekranu, focus i zmiana wielkości okna.
- [ ] Startup, idle memory, CPU, interaction latency, scrolling i installer size zmierzone na tej samej maszynie względem Tauri.

### Dokumentacja i release
- [ ] README opisuje aktualny produkt, nieplanowane funkcje są oznaczone, a linki do downloadów wskazują aktualny, zaakceptowany release.
- [ ] CHANGELOG/release notes podają zmianę, migrację danych użytkownika, znane ograniczenia i procedurę rollback.
- [ ] DATA_LICENSES.md, ASSET_REGISTER.md i THIRD_PARTY_NOTICES.md odpowiadają faktycznym zasobom.
- [ ] Security/incident contacts i procedura prywatnego zgłoszenia są aktualne.
- [ ] Brak P0/P1, brak nierozwiązanych konfliktów PR i wszystkie wymagane checki zielone na commitcie, który jest faktycznie scalany.

## 20. Kolejność pracy po audycie

1. **P0 — aktualny CI:** potwierdzić Chromium E2E, Pages runtime, Web typecheck/build, PostGIS oraz Windows release artefact na tym samym SHA.
2. **P0 — desktop runtime:** dodać real acceptance testy ustawień, request cancellation, saved records, HiDPI i install/update/rollback; nie mylić unit tests z testami użytkowymi.
3. **P1 — real-browser snapshot reader:** dodać stream abort test dla 10 MiB, malformed UTF-8, network failure i LKG fallback w Chromium.
4. **P1 — dostępność:** axe/WCAG scan, screen reader, focus order, contrast i przegląd ręczny na 200% zoom oraz mobile. Podstawowe skip-link i reduced-motion są już pokryte w Chromium.
5. **P1 — eksport statycznych danych:** dopiero po zamknięciu praw, atrybucji, schema v2, LKG endpointu i testów wszystkich 18 modułów.
6. **P1 — API/authz i worker:** pełne OpenAPI/contract tests, rights regression oraz fault-injection dla crash po commit strony, wznowienia checkpointu i stale ingestion run. Macierz RBAC, fail-closed guard oraz IGDB bounded response/retry są już pokryte testami.
7. **Cutover:** oddzielny release tylko po akceptacji maintainerów; Tauri pozostaje rollbackiem do czasu zaakceptowania natywnego klienta.

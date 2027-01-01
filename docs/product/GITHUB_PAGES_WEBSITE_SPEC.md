# Specyfikacja i dokumentacja publicznej strony GAME INDUSTRY ATLAS

**Dokument:** specyfikacja produktu, interfejsu i architektury strony GitHub Pages  
**Wersja:** 1.0.0  
**Stan:** opisuje działającą implementację oraz oddzielnie oznaczone wymagania docelowe  
**Adres produkcyjny:** https://f4ntis.github.io/game-industry-atlas/  
**Katalog źródłowy strony:** `site/`  
**Język interfejsu:** angielski · **Język dokumentacji:** polski

---

## 1. Cel i granice dokumentu

Dokument opisuje wyłącznie publiczną stronę GAME INDUSTRY ATLAS publikowaną przez GitHub Pages: strukturę informacji, widoki, nawigację, zachowania interfejsu, dane, ograniczenia statycznego hostingu, PWA, dostępność, bezpieczeństwo, testy i kryteria akceptacji.

Nie jest to specyfikacja desktopu ani serwerowego panelu administracyjnego. Pełna wizja produktu znajduje się w [głównej specyfikacji GIA](GAME_INDUSTRY_ATLAS_SPECYFIKACJA.md), a wymagania wdrożeniowe strony — w [planie GitHub Pages](GITHUB_PAGES_PRODUCT_PLAN.md) i [dokumentacji technicznej](../engineering/GITHUB_PAGES.md).

**Najważniejsza granica:** GitHub Pages jest osobnym, statycznym produktem. Nie uruchamia Next.js, endpointów API, PostgreSQL/PostGIS ani workera. Aplikacja desktopowa łączy się z dedykowanym backendem i nie używa statycznego snapshotu strony jako bazy danych.

W dalszej części stosowane są cztery statusy:
- **Działa** — mechanizm istnieje w kodzie; nie oznacza to, że istnieją rekordy do wyświetlenia.
- **Działa warunkowo** — działa, gdy snapshot zawiera odpowiednie zatwierdzone dane albo dostępna jest usługa zewnętrzna.
- **Wymaga backendu** — wymaga osobno hostowanego serwera, bazy lub workera.
- **Planowane** — wymaganie docelowe, którego nie wolno przedstawiać jako gotowej funkcji.

## 2. Tożsamość produktu

Strona jest publicznym workspace'em do eksplorowania branży gier, a nie wyłącznie stroną promocyjną. Ma prowadzić użytkownika od przeglądu branży do katalogów, profili, mapy i danych źródłowych.

Zasady produktu:
- ważne informacje powinny mieć źródło, datę i czytelny status wiarygodności;
- nie wolno wymyślać firm, gier, lokalizacji, wyników finansowych, cen, nagród ani statystyk;
- niezweryfikowane materiały pozostają poza publicznym snapshotem;
- publikacja respektuje licencje, warunki API, atrybucję i prawa do redystrybucji;
- brak danych jest poprawnym stanem interfejsu;
- strona może czytać wyłącznie publiczne dane przeznaczone do publikacji.

## 3. Mapa informacji i nawigacja

Strona ma stronę startową Overview oraz **18 modułów produktu** pogrupowanych w cztery sekcje. Overview nie jest wliczany do liczby modułów.

### 3.1. Discover

| Trasa | Widok | Zakres |
|---|---|---|
| `#/` | Overview | Przegląd atlasu, status danych i skróty do modułów. |
| `#/explore` | Explore map | Mapa świata, publiczne lokalizacje organizacji, warstwy i filtry. |
| `#/developers` | Developers | Katalog studiów i organizacji pełniących rolę developerów. |
| `#/publishers` | Publishers | Katalog wydawców, marek i jednostek publishingowych. |
| `#/countries` | Countries | Eksploracja danych według państw i pokrycia geograficznego. |
| `#/cities` | Cities | Katalog miast, hubów i powiązanych lokalizacji firm. |

### 3.2. Game database

| Trasa | Widok | Zakres |
|---|---|---|
| `#/games` | Games library | Encyklopedia gier, aliasy, platformy i powiązane firmy. |
| `#/releases` | Release calendar | Daty premier według gry, platformy, regionu i pewności daty. |
| `#/updates` | Game updates | Oficjalne aktualizacje, patche, hotfixy i komunikaty. |
| `#/awards` | Awards | Archiwum ceremonii, kategorii, nominacji i zwycięzców. |
| `#/franchises` | Franchises | Serie gier oraz relacje sequel, prequel, remake i spin-off. |

### 3.3. Industry intelligence

| Trasa | Widok | Zakres |
|---|---|---|
| `#/financials` | Financial insights | Źródłowe dane finansowe i obserwacje z opisem metody. |
| `#/markets` | Public companies | Emitenci, tickery, giełdy, raporty i status danych rynkowych. |
| `#/stores` | Stores & distribution | Sklepy, platformy, publiczne warunki dystrybucji i opłaty. |
| `#/newsroom` | Newsroom | Zatwierdzone wiadomości i materiały redakcyjne ze źródłami. |
| `#/reports` | Monthly reports | Raporty okresowe, data cutoff i metodologia. |

### 3.4. System

| Trasa | Widok | Zakres |
|---|---|---|
| `#/data-sources` | Data sources | Rejestr źródeł, status konfiguracji, prawa i świeżość danych. |
| `#/data-activity` | Data activity | Publiczne podsumowania importów i aktywności walidacji. |
| `#/recognition` | Recognition | Przekrojowy widok wyróżnionych gier i organizacji. |

Awards jest katalogiem ceremonii i wyników, a Recognition — przekrojowym widokiem wyróżnionych encji z tych samych zatwierdzonych danych. Nie mogą tworzyć dwóch niezależnych źródeł tych samych nagród.

### 3.5. Dodatkowe strony i pliki

- `about.html` — publiczna prezentacja projektu, oddzielona od workspace'u.
- `404.html` — statyczna strona błędu hostingu.
- `manifest.webmanifest` — metadane instalowalnej wersji PWA.
- `service-worker.js` — cache publicznego shellu i snapshotu.
- `robots.txt` i `sitemap.xml` — reguły indeksowania oraz deklaracja strony.
- `data/snapshot.json` — publiczne dane konsumowane przez aplikację przeglądarkową.

## 4. Układ i zachowanie interfejsu

### 4.1. Główny shell

Standardowy widok składa się z:
1. **Lewy pasek nawigacji** — logo, cztery grupy modułów, aktywna sekcja, status STATIC PREVIEW i link do repozytorium.
2. **Górny pasek** — przycisk nawigacji mobilnej, globalna wyszukiwarka, status preview i oznaczenie projektu.
3. **Obszar główny** — kategoria, tytuł, opis oraz treść modułu.
4. **Stopka** — rok, licencja, About, dokumentacja i repozytorium.

Aktywna trasa musi być widoczna wizualnie i semantycznie przez `aria-current="page"`. Kliknięcie logo lub Overview przenosi na stronę startową.

### 4.2. Globalne wyszukiwanie

- Pole jest dostępne w górnym pasku.
- Skrót `Ctrl+K` lub `Cmd+K` ustawia fokus w wyszukiwarce.
- Wyniki są dzielone na moduły oraz rekordy z aktualnego snapshotu.
- Aktualny zakres rekordów obejmuje organizacje, gry, kraje i miasta.
- Wybór wyniku prowadzi do właściwego modułu z parametrem wyszukiwania.
- `Escape` zamyka listę wyników.
- Pusta lista oznacza brak dopasowań, a nie błąd danych.

Globalne wyszukiwanie nie wykonuje zapytania SQL i nie przeszukuje Internetu. Zakres wyników jest ograniczony do danych opublikowanych w pobranym snapshocie.

### 4.3. Katalogi i tabele

Widoki katalogowe korzystają z konfiguracji modułu: tytułu, opisu, kolumn, zakresu danych i komunikatu pustego stanu. Przy dostępnych rekordach użytkownik może:
- filtrować rekordy polami danego modułu;
- sortować kolumny rosnąco i malejąco;
- pobrać CSV aktualnie wyświetlonych, przefiltrowanych wierszy;
- przejść do odpowiedniej kategorii z globalnego wyszukiwania.

Eksport CSV neutralizuje wartości rozpoczynające się od `=`, `+`, `-` lub `@`, także po białych znakach i BOM. Cudzysłowy w polach muszą być podwajane zgodnie z formatem CSV. Przy pustej tabeli eksport jest wyłączony.

### 4.4. Stany modułów

Każdy moduł powinien rozróżniać ładowanie danych, prawidłowy snapshot, pustą kategorię, snapshot nieaktualny, brak snapshotu lub błąd pobierania, nieaktywne źródło i ograniczenie wymagające backendu.

W pustym stanie należy wyjaśnić przyczynę braku danych. Nie wolno sugerować, że rekordy istnieją, jeżeli ich nie opublikowano.

## 5. Specyfikacja mapy Explore

### 5.1. Przeznaczenie

Mapa służy do eksplorowania publicznie potwierdzonych lokalizacji firm, biur i studiów. Nie może przedstawiać zgadywanych współrzędnych jako rzeczywistych adresów.

### 5.2. Warstwy i interakcje

Docelowe filtry obejmują role organizacji (developer, publisher), państwo i region, źródło, status potwierdzenia oraz poziom dokładności lokalizacji, o ile pole jest dostępne publicznie.

Mapa obsługuje przesuwanie, przybliżanie, klastry i kliknięcie punktu. Popup pokazuje nazwę podmiotu, lokalizację, źródło i atrybucję. Treść popupu ma być wstawiana jako tekstowy DOM, nie niezaufany HTML.

### 5.3. Walidacja punktów

Punkt jest wyświetlany tylko wtedy, gdy:
- długość i szerokość geograficzna są liczbami skończonymi;
- wartości mieszczą się odpowiednio w zakresie `-180…180` i `-90…90`;
- rekord ma wymagane źródło i atrybucję;
- rekord przeszedł zatwierdzenie i kontrolę praw do publikacji.

Brak współrzędnych nie może być zastępowany punktem `0,0`. Błąd stylu lub kafelków mapy nie może blokować pozostałych modułów.

### 5.4. Usługa mapowa

Aktualny kod używa MapLibre GL JS oraz stylu OpenFreeMap Dark. Zewnętrzny styl i kafelki wymagają Internetu i nie są częścią offline cache PWA. Atrybucja dostawcy mapy i danych mapowych musi pozostawać widoczna i zgodna z warunkami usługi.

## 6. Publiczny snapshot danych

### 6.1. Rola snapshotu

Strona pobiera publiczny plik `site/data/snapshot.json`. Nie jest to kopia całej bazy PostgreSQL ani magazyn roboczy. Powinien zawierać tylko jawne pola zatwierdzonych rekordów, które mogą być redystrybuowane jako pliki publiczne.

Kontrakt wersji 1:

| Pole | Typ / reguła |
|---|---|
| `schemaVersion` | liczba całkowita; obecnie `1` |
| `mode` | `static-preview` albo `published` |
| `generatedAt` | `null` w preview albo prawidłowy UTC ISO-8601 w published |
| `organizations` | tablica publicznych organizacji |
| `games` | tablica publicznych gier |
| `countries` | tablica państw |
| `cities` | tablica miast |
| `mapLocations` | tablica lokalizacji z prawidłowymi współrzędnymi i atrybucją |
| `sources` | tablica publicznych opisów źródeł i ich statusów |
| `activity` | tablica publicznych podsumowań aktywności |

Nieznany `schemaVersion`, nieobsługiwany tryb, brak wymaganej tablicy, nieprawidłowy timestamp lub przekroczenie limitu rozmiaru powoduje odrzucenie snapshotu. Przeglądarka odczytuje odpowiedź strumieniowo i ogranicza ją do 10 MiB przed parsowaniem JSON.

### 6.2. Stany świeżości

- `static-preview` to jawny podgląd, bez deklaracji live.
- `published` zawiera datę wygenerowania.
- Snapshot jest oznaczany jako stale po 90 minutach bez nowej publikacji.
- Timestamp przesunięty o więcej niż 5 minut w przyszłość wskazuje błąd zegara.
- `unavailable` oznacza brak poprawnego snapshotu i wymaga bezpiecznego stanu pustego.

Godzina prezentowana użytkownikowi może być lokalizowana do jego strefy, ale oryginalny timestamp UTC musi pozostać możliwy do odczytania.

### 6.3. Stan obecny i automatyczna publikacja

Aktualny plik jest trybem `static-preview` i zawiera puste katalogi organizacji, gier, państw, miast, lokalizacji i aktywności. Nie są to dane produkcyjne.

Automatyczne odświeżanie co 30 minut jest wymaganiem docelowym, a nie działającą obecnie funkcją. Przed uruchomieniem wymagane są:
1. osobny, tylko do odczytu endpoint eksportu publicznego;
2. dedykowany token GitHub Actions, nie token administratora;
3. filtr rekordów zatwierdzonych i dozwolonych do redystrybucji;
4. walidacja schematu, atrybucji, daty i rozmiaru;
5. zapis atomowy i zachowanie ostatniego poprawnego snapshotu;
6. monitoring błędów i testy odmowy publikacji rekordów o nieznanych prawach.

Sama częstotliwość workflow nie gwarantuje częstotliwości aktualizacji źródła danych.

## 7. PWA i zachowanie offline

Strona jest instalowalną Progressive Web App:
- manifest i ścieżki używają lokalizacji względnych względem katalogu projektu GitHub Pages;
- zakres aplikacji ogranicza się do strony projektu;
- Service Worker ma cache wersjonowany identyfikatorem buildu;
- nowy cache jest akceptowany dopiero po pobraniu i walidacji zasobów publicznych oraz snapshotu;
- niepełna instalacja nie może usunąć poprawnego cache aktywnej wersji;
- HTML, skrypty, style i snapshot używają network-first z fallbackiem do ostatniej poprawnej kopii;
- pozostałe zasoby publiczne tej samej domeny mogą używać cache-first.

Nigdy nie wolno cache'ować żądań `POST`, ścieżek API, operacji mutujących, odpowiedzi autoryzowanych ani zasobów zewnętrznych (w tym kafelków mapy).

Offline dostępne są tylko shell i ostatni poprawny publiczny snapshot oraz lokalne zasoby zapisane w cache. Logowanie, funkcje serwerowe, aktualne dane z backendu i zewnętrzne kafelki mapy wymagają Internetu.

PWA nie jest instalatorem Windows `.exe`. Instalator desktopowy i jego aktualizacje stanowią odrębny produkt.

## 8. Wygląd i system wizualny

### 8.1. Kierunek graficzny

- dominujące tło: bardzo ciemne, zbliżone do `#09090b`;
- główna barwa akcentu: czerwień `#d92d32`;
- tekst główny: biały lub jasnoszary;
- powierzchnie: grafitowe odcienie o czytelnym kontraście;
- typografia: Inter z systemowym zestawem fallback;
- ikony: spójne, wektorowe, oparte na prostych konturach;
- logo: oryginalny asset projektu, bez zastępowania go losową grafiką.

Projekt ma przypominać profesjonalny panel danych i narzędzie badawcze. Nie należy dodawać nadmiernych gradientów, dekoracyjnych kart bez funkcji, drobnych ikon ani sztucznych danych statystycznych. Hierarchia ma wynikać z typografii, odstępów, siatki, kontrastu i aktywnego stanu.

### 8.2. Responsywność

- Desktop: boczna nawigacja pozostaje widoczna; treść korzysta z szerokości roboczej.
- Tablet: ogranicza się liczbę równoległych kolumn, tabele zachowują czytelność.
- Mobile: nawigacja jest wysuwanym panelem z overlay; przycisk menu aktualizuje `aria-expanded`; kontrolki mają użyteczne obszary dotykowe.
- Minimalna szerokość widoku to 320 CSS px; niekontrolowane poziome przewijanie całej strony jest niedopuszczalne.
- Szerokie tabele mogą przewijać się wewnątrz własnego kontenera.

Nie należy deklarować zgodności z poziomem WCAG bez audytu i testów manualnych.

## 9. Dostępność i obsługa klawiaturą

Wymagania:
- pomijalny link Skip to content;
- logiczna hierarchia nagłówków i semantyczne regiony;
- etykiety formularzy i czytelne nazwy przycisków;
- widoczny fokus klawiatury;
- aktywna trasa oznaczona semantycznie;
- zamykanie nawigacji i wyników wyszukiwania klawiszem Escape;
- wyszukiwarka dostępna przez Ctrl+K / Cmd+K;
- znaczenie kontrolek nie może zależeć wyłącznie od koloru;
- ograniczenie animacji dla reduced motion;
- opisowe etykiety mapy i alternatywny sposób dotarcia do danych lokalizacji.

Testy automatyczne są punktem wyjścia, a nie dowodem pełnej dostępności. Konieczne pozostają testy z klawiaturą i czytnikiem ekranu w rzeczywistych przeglądarkach.

## 10. Bezpieczeństwo i prywatność

- Wszystkie pliki strony oraz snapshot są publiczne i mogą zostać skopiowane po wdrożeniu.
- Żadnych tokenów, haseł, danych reviewerów, prywatnych rekordów ani surowych payloadów dostawców w katalogu `site/`.
- Wartości pochodzące z zewnętrznych danych muszą być escapowane przed osadzeniem w HTML.
- Popup mapy używa tekstowych węzłów DOM.
- Adresy zewnętrzne muszą być walidowane i otwierane z odpowiednią ochroną `rel`.
- Dane mapy przechodzą walidację koordynatów i atrybucji.
- Snapshot nie może zawierać informacji, których prawa redystrybucji nie zostały potwierdzone.
- Service Worker omija ścieżki prywatne, API, żądania autoryzowane i operacje zapisu.

Strona nie ma własnego systemu logowania ani ról i nie może podejmować decyzji uprawnień. Każda funkcja wymagająca uprawnień należy do osobnego serwera.

## 11. Granica strony i pozostałych produktów GIA

| Produkt / warstwa | Odpowiedzialność | Czego nie robi |
|---|---|---|
| GitHub Pages | Publiczny UI, nawigacja, wyszukiwanie w snapshotcie, mapa, PWA | Nie uruchamia serwera, DB, auth ani workerów |
| Desktop Tauri | Windowsowy klient UI i połączenie z API | Nie używa snapshotu Pages jako aktualnej bazy |
| Native Rust | Równoległy prototyp migracji UI desktopu | Nie jest obecnie produkcyjnym wydaniem desktopowym |
| Next.js API | Autoryzacja, walidowane operacje i dostęp do danych | Nie jest hostowane przez GitHub Pages |
| PostgreSQL/PostGIS | Kanoniczne rekordy, relacje, źródła i lokalizacje | Nie powinien być udostępniony bezpośrednio przeglądarce |
| Worker | Harmonogramy i pobieranie danych ze źródeł | Nie publikuje automatycznie niezweryfikowanych kandydatów |

Desktop korzysta z dedykowanego backendu, a nie ze statycznego snapshotu strony. Nie należy budować rozwiązania, w którym API desktopu odczytuje plik Pages aktualizowany co pół godziny jako zamiennik bazy.

## 12. Struktura plików strony

| Ścieżka | Funkcja |
|---|---|
| `site/index.html` | Punkt wejścia workspace'u i metadane HTML |
| `site/about.html` | Publiczna prezentacja projektu |
| `site/404.html` | Statyczna strona błędu |
| `site/assets/app.js` | Główna logika, routing, moduły, snapshot i mapa |
| `site/assets/app.css` | Style workspace'u |
| `site/assets/workspace-enhancements.js` | Ulepszenia wyszukiwarki, sortowania i eksportu tabel |
| `site/assets/workspace-refinement.css` | Dodatkowe reguły prezentacji |
| `site/assets/pwa.js` | Rejestracja Service Workera |
| `site/service-worker.js` | Cache publicznych zasobów i strategia offline |
| `site/manifest.webmanifest` | Ustawienia instalowanej PWA |
| `site/data/snapshot.json` | Publiczny snapshot wersjonowany schematem |
| `site/robots.txt`, `site/sitemap.xml` | Wskazówki indeksowania |
| `.github/workflows/pages.yml` | Walidacja, pakowanie i deployment Pages |
| `scripts/validate_site.py` | Kontrole struktury, assetów i kontraktu danych |
| `scripts/test_site_runtime.test.mjs` | Testy zachowania snapshotu, cache i offline |

## 13. Budowanie i publikacja

Workflow Pages:
1. kopiuje oryginalne logo do `site/assets/logo.webp`;
2. stempluje nazwę cache Service Workera identyfikatorem buildu;
3. waliduje strukturę strony oraz snapshot;
4. sprawdza składnię głównych skryptów przeglądarkowych;
5. uruchamia testy runtime Service Workera i scenariuszy awarii;
6. pakuje wyłącznie katalog `site/`;
7. wdraża artefakt przez GitHub Pages, jeśli Pages jest włączone.

Build i deployment muszą pozostać niezależne od buildu Next.js i aplikacji desktopowej. Błąd danych, walidacji lub cache ma zatrzymać publikację, nie może automatycznie nadpisać ostatniej poprawnej wersji.

## 14. Testy i kryteria odbioru

### 14.1. Testy obowiązkowe

- prawidłowy start pod adresem projektu GitHub Pages z prefiksem ścieżki;
- działające wszystkie 18 tras modułów i strona Overview;
- brak błędów składni JS i nieistniejących ścieżek assetów;
- stany: loading, preview, published, stale, unavailable, empty;
- walidacja schematu snapshotu i limitu 10 MiB;
- odrzucanie niepoprawnego UTF-8 i błędnego JSON;
- wyszukiwanie modułów i dostępnych rekordów;
- sortowanie tabel i bezpieczny eksport CSV;
- brak punktów mapy bez prawidłowych współrzędnych i atrybucji;
- fallback mapy bez blokowania reszty workspace'u;
- poprawny zakres PWA pod `/game-industry-atlas/`;
- brak cache API, Authorization, non-GET i zewnętrznych kafelków;
- zachowanie poprzedniego cache w razie nieudanej aktualizacji Service Workera;
- nawigacja mobilna i podstawowe testy klawiaturą;
- poprawny build i deployment GitHub Pages.

### 14.2. Definition of Done

Strona może być uznana za gotową, gdy:
1. wszystkie publiczne trasy są osiągalne i wyświetlają poprawny stan danych;
2. żaden rekord ani wskaźnik nie jest wymyślony;
3. wszystkie dane publiczne mają zatwierdzone źródło i prawa;
4. interfejs działa przy szerokości mobilnej i desktopowej;
5. mapa, wyszukiwarka, filtry, sortowanie i CSV mają pozytywne testy;
6. PWA działa pod ścieżką projektu i nie cache'uje treści prywatnych;
7. nie ma kluczy, tokenów ani operacji administracyjnych w statycznych plikach;
8. statyczny build jest niezależny od backendu i desktopu;
9. walidacja i deployment sprawdzają dokładnie ten artefakt, który jest publikowany.

## 15. Ograniczenia i kolejność rozwoju

### Obecne ograniczenia

- Katalogi nie mają jeszcze zatwierdzonych danych produkcyjnych; snapshot pozostaje pustym preview.
- Publiczne źródła i collectory są w trakcie konfiguracji i przeglądu praw.
- Dane katalogowe są wyszukiwane wyłącznie w pobranym snapshotcie.
- Live SQL search, dynamiczne paginowanie i autoryzacja wymagają backendu.
- Automatyczny eksport snapshotu i harmonogram 30-minutowy nie są jeszcze wdrożone.
- Kafelki mapy i wybrane usługi zewnętrzne nie działają offline.
- Automatyczny newsroom i generowanie raportów nie mogą publikować bez zatwierdzenia redakcyjnego.

### Kolejność rozwoju

1. **Jakość interfejsu:** spójność nawigacji, czytelność, responsywność, klawiatura i stany błędów.
2. **Jakość danych:** schemat snapshotu, zatwierdzanie źródeł, prawa i atrybucja.
3. **Profile i relacje:** profile organizacji, gier, wydań, miast i relacji.
4. **Publikacja snapshotu:** dedykowany eksport publiczny, zachowanie ostatniej dobrej wersji i monitoring.
5. **Rozszerzone moduły:** mapowe klastry, raporty, nagrody, newsroom i widoki finansowe — wyłącznie w zakresie realnie dostępnych danych.
6. **Testy przeglądarkowe:** automatyzacja kluczowych ścieżek i manualne sprawdzenie PWA, dostępności oraz wydajności.

**Kryterium nadrzędne:** strona ma przedstawiać wiarygodny, czytelny i szybki obraz publicznych danych GIA. Nie może udawać, że funkcje serwerowe lub nieistniejące rekordy są już dostępne.

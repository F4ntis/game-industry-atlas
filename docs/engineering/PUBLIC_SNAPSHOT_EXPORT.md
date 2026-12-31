# Publiczny snapshot GitHub Pages — kontrakt eksportu i odświeżania

## Status

Ten dokument opisuje docelowy eksport publicznych danych z GIA backendu do statycznej strony GitHub Pages. **Eksporter, zabezpieczony endpoint eksportowy i harmonogram co 30 minut nie są jeszcze wdrożone.** Aktualny plik `site/data/snapshot.json` pozostaje artefaktem `static-preview`; nie wolno oznaczać go jako live ani generować przykładowych rekordów tylko po to, aby zapełnić UI.

GitHub Pages ma pozostać całkowicie statyczne. Przeglądarka pobiera jeden JSON snapshot wraz z zasobami statycznymi. Nie łączy się bezpośrednio z Next.js API, PostgreSQL, dostawcami danych ani usługami wymagającymi sekretów.

## 1. Granice architektury

Docelowy przepływ:

```text
GitHub Actions (harmonogram / ręczne uruchomienie)
  -> uwierzytelniony endpoint eksportowy GIA backendu
    -> read-only transakcja PostgreSQL REPEATABLE READ
      -> istniejące publiczne read-modele
      -> ponowna kontrola praw, atrybucji i statusu publikacji
    <- wersjonowany JSON snapshot + generatedAt + sekcje
  -> walidacja schematu, kompletności, rozmiaru i świeżości
  -> zapis last-known-good snapshot
  -> statyczny build GitHub Pages
  -> publikacja artefaktu Pages

GitHub Pages:
  -> HTML / CSS / JavaScript / JSON
  -> brak dostępu do API i bazy w runtime przeglądarki
```

Rozdzielenie produktów pozostaje bezwzględne:

- strona jest statycznym artefaktem publikowanym przez GitHub Pages;
- backend jest oddzielną usługą Next.js/API;
- PostgreSQL/PostGIS nie jest częścią Pages ani instalatora;
- desktop Rust korzysta z osobnego API i nie pobiera snapshotu strony jako bazy danych;
- snapshot nie jest źródłem prawdy ani miejscem zapisu danych kanonicznych.

## 2. Moduły strony a istniejące read-modele

Poniższa tabela opisuje stan kodu na gałęzi rozwojowej. Istnienie funkcji odczytującej nie oznacza jeszcze automatycznej publikacji: eksporter musi zachować te same bramki praw, zatwierdzenia, atrybucji i zakresu danych.

| Moduł UI | Dane / read-model w backendzie | Stan i uwagi przed eksportem |
| --- | --- | --- |
| Overview | `getIndustryOverviewMetrics` oraz agregacje z pozostałych sekcji | Uwaga: obecna funkcja liczy wszystkie organizacje z rolami developer/publisher i wszystkie gry z tabel kanonicznych, bez identycznego filtra co publiczne listy. Nie używać jej jako licznika publicznych rekordów; liczniki wyliczać z wyeksportowanych tablic albo dodać agregat z tymi samymi bramkami. Wszystkie liczniki muszą pochodzić z tej samej transakcji. |
| Explore map | `listMapLocations` | Najsilniejsza istniejąca bramka: publiczna lokalizacja, znana precyzja, dozwolone prawa redystrybucji, zatwierdzony evidence współrzędnych i wymagany tekst atrybucji. Obecny limit wynosi 500 punktów i zwraca flagę `truncated`; eksport musi przerwać publikację przy truncation albo jawnie raportować kompletność. |
| Developers | `listOrganizations({ role: "developer" })` | Read-model ogranicza role; publiczne lokalizacje są redukowane do miasta i kraju. Zapytanie nie nakłada osobnej field-evidence bramki na samą `display_name`; przed eksportem sprawdzić pochodzenie i prawa dla głównej nazwy i pozostałych kanonicznych pól. |
| Publishers | `listOrganizations({ role: "publisher" })` | Jak wyżej. Organizacja może pełnić obie role; eksport powinien deduplikować rekordy po stabilnym ID i zachować obie role. |
| Countries | `listCountries` | Istnieje paginowany katalog referencyjny. Zapytanie nie łączy każdej nazwy kraju z evidence w samym read-modelu; eksporter musi uwzględnić zatwierdzoną politykę źródła importu i licencję zbioru państw. |
| Cities | `listCities` | Istnieje katalog miast z agregatem publicznych lokalizacji. Licznik lokalizacji sprawdza prawa i evidence współrzędnych, ale nazwy miast/regionów pochodzą z referencyjnego katalogu; eksporter musi sprawdzić politykę importu tego katalogu. |
| Games library | `listGames` | Powiązania developer/publisher, aliasy, platformy i release są filtrowane przez dozwolone evidence. Przed publikacją należy potwierdzić provenance głównego tytułu, statusu i pozostałych pól kanonicznych. |
| Release calendar | `listGameReleaseCalendar` | Filtrowane po prawach evidence i źródła. Obecny read-model nie zwraca pełnej polityki atrybucji źródła; należy ją dodać i wyświetlać, zanim rekordy będą publikowane snapshotem. |
| Game updates | `listPublishedNews({ gameOnly: true })` jest najbliższym istniejącym read-modelem | To lista opublikowanych wiadomości powiązanych z grą, a nie kompletny rejestr patchy/hotfixów/rozszerzeń. UI nie może przedstawiać jej jako pełnej historii aktualizacji gry bez dedykowanego modelu aktualizacji. |
| Awards | `listAwardResults` | Wyniki nominacji mają bramkę rights status i redistribution status. Brakuje jawnego pola tekstu atrybucji w modelu eksportowym; należy uzupełnić kontrakt. |
| Franchises | `listFranchises` | Zarówno franchise, jak i relation oraz daty release są filtrowane po prawach evidence i źródła. Należy zachować provenance/agregację źródeł i nie wyprowadzać relacji przez podobieństwo tytułów. |
| Financial insights | `listFinancialObservations` | Wyniki filtrują evidence i source po prawach redystrybucji oraz zachowują kind, walutę i okres. Brakuje jawnego tekstu atrybucji; wartość `not_disclosed` nie może być prezentowana jako zero. |
| Public companies | `listMarketSecurities` | Listing i obserwacja rynku filtrują dozwolone evidence i źródła. Model zachowuje feed timing i datę obserwacji, ale należy rozszerzyć kontrakt o atrybucję oraz pilnować etykiet realtime/delayed. |
| Stores & distribution | `listStorefronts` | Odczyt wymaga publicznych warunków lub zatwierdzonego evidence z dozwolonymi prawami. Atrybucja i data obowiązywania warunków muszą być wyświetlane przy wartościach procentowych. |
| Newsroom | `listPublishedNews` | Silniejsze warunki: status published, prawa news/evidence/source, aktywne źródło, zatwierdzona polityka źródła. Zachować datę publikacji, datę wykrycia i źródło; nie publikować draftów. |
| Monthly reports | `listPublishedReports` | Odczyt filtruje `publication_status = 'published'`, ale query nie wykonuje samodzielnie kontroli rights dla wszystkich danych użytych w raporcie. Przed eksportem audytować proces publikacji: niezależna akceptacja metodologii, cutoff danych, źródła, prawa i atrybucja. Sam status published nie zastępuje walidacji źródeł. |
| Data sources | `listDataSources` | Zwraca maksymalnie 100 źródeł, także wyłączonych lub niezatwierdzonych, oraz oczyszcza URL-e. Eksporter nie może bezrefleksyjnie publikować całego wyniku; musi jawnie zdecydować, które pola rejestru są publiczne, i wykrywać przekroczenie limitu. |
| Data activity | `listIngestionActivity` | Paginowany read-model ma bezpieczny kod błędu, ale obecne zapytanie nie filtruje źródła według publicznej polityki. Snapshot powinien zawierać tylko ostatnie 50 runów dla jawnie dozwolonych źródeł i wyłącznie minimalne statusy/liczniki. Nie publikować run IDs, treści wyjątków ani payloadów, jeśli nie są konieczne do publicznego interfejsu. |
| Recognition | `listAwardPrograms` + `listAwardResults` lub zatwierdzony podzbiór wyników | Nie ma osobnego kompletnego read-modelu Recognition. Można współdzielić wyniki award tylko po uzgodnieniu semantyki programu, roku, kategorii i odbiorcy; nie dublować danych pod inną nazwą bez wyjaśnienia. |

### Ograniczenia istniejących read-modeli

- Funkcje stron operacyjnych ograniczają pojedynczą stronę do 50 rekordów i wymagają paginacji.
- `listMapLocations` ma limit 500 i jawny wskaźnik truncation.
- `listDataSources` ma twardy limit 100 bez metadanych paginacji; przed eksportem trzeba wykonać osobny count albo dodać paginację.
- `listIngestionActivity` dopuszcza pageSize do 50; dla statycznego panelu ostatnich uruchomień wystarczy jawnie określone okno 50 rekordów.
- Niektóre operacyjne read-modele filtrują prawa redystrybucji, ale nie zwracają `attributionRequired` i `attributionText`. Eksporter nie może ich zgadywać ani zastępować domyślną nazwą dostawcy.
- Publiczne URL-e z read-modeli muszą być odrzucane, gdy nie przechodzą walidacji HTTP(S). Fallback z `safePublicUrl(url)` do surowej wartości z bazy jest niedozwolony; invalid URL ma zostać `null`, a typ TypeScript musi to odzwierciedlać.
- Read-model `listPublishedReports` opiera się na statusie publikacji; proces zatwierdzenia musi być audytowany osobno.
- `listPublishedNews({ gameOnly: true })` nie jest równoważne z pełnym rejestrem patchy i hotfixów.
- Snapshot v1 wymaga siedmiu głównych tablic. Pozostałe moduły odczytują opcjonalne właściwości `snapshot[slug]`; brak tablicy może być mylony z brakiem rekordów. Kontrakt docelowy musi rozróżniać: dane dostępne, brak zatwierdzonych rekordów, moduł jeszcze nieobsługiwany i błąd eksportu.

## 3. Docelowy kontrakt snapshotu

Nowy kontrakt powinien być wersjonowany (snapshot schema v2), bez zmiany semantyki istniejącego v1 w miejscu. Każda sekcja musi mieć:
- tablicę danych;
- jawny status sekcji: `ready`, `empty` albo `unsupported`;
- liczbę wyeksportowanych rekordów;
- informację o kompletności/truncation;
- opcjonalny `sourceObservedAt`/freshness cutoff, jeśli read-model ma wiarygodną datę źródłową.

Poziom główny:
- `schemaVersion: 2`;
- `mode: "published"`;
- `generatedAt` w UTC ISO-8601;
- `dataCutoffAt` — wspólny cutoff transakcji eksportowej;
- `sections` — status i licznik każdego z 18 modułów;
- publiczne tablice sekcji;
- brak konfiguracji, sekretów, prywatnych URL-i, dokładnych adresów lub danych dostępowych.

`generatedAt` opisuje czas wygenerowania snapshotu, a nie czas odświeżenia wszystkich źródeł. UI musi odróżniać świeżość snapshotu od `lastObservedAt` poszczególnych źródeł i nie może nazywać danych live tylko dlatego, że plik został ponownie opublikowany.

## 4. Eksporter backendowy

Docelowy endpoint, np. `GET /api/internal/public-snapshot`:
1. Wymaga serwerowego tokenu Bearer `GIA_PUBLIC_SNAPSHOT_TOKEN` o wysokiej entropii.
2. Porównuje sekret w stałym czasie; nie loguje nagłówka Authorization ani wartości sekretu.
3. Nie włącza CORS dla przeglądarek i nie jest linkowany przez stronę.
4. Odmawia eksportu, jeżeli baza nie jest skonfigurowana.
5. Otwiera jedną transakcję `REPEATABLE READ READ ONLY`, aby wszystkie sekcje pochodziły z jednego spójnego odczytu.
6. Korzysta wyłącznie z istniejących read-modeli albo z nowych zapytań o tych samych bramkach praw. Nie wykonuje mutacji, importów ani zatwierdzeń.
7. Dla każdej strony weryfikuje stabilny `total`, liczbę rekordów, kolejność i brak nieoczekiwanych duplikatów.
8. Nie publikuje częściowego snapshotu, gdy krytyczna sekcja zwróci błąd lub przekroczy limit.
9. Dla sekcji bez bezpiecznego read-modelu zwraca jawne `unsupported`; nie wypełnia jej danymi zastępczymi.
10. Serializuje JSON, sprawdza jego rozmiar i waliduje finalny kontrakt przed odpowiedzią.

### Limity początkowe

| Obszar | Limit początkowy | Zachowanie po przekroczeniu |
| --- | ---: | --- |
| Pojedyncza strona SQL | 50 rekordów | Kontynuuj kolejną stroną |
| Organizacje / gry / release / awards / finanse / market / newsroom / reports | 5 000 na sekcję | Przerwij cały export; nie publikuj części |
| Państwa | 500 | Przerwij export, jeśli wynik jest ucięty |
| Miasta | 5 000 | Przerwij cały export; nie publikuj części |
| Publiczne lokalizacje | 500 | Przerwij export, gdy `truncated = true` |
| Rejestr źródeł | 100 | Najpierw count; przerwij, jeśli limit przekroczony |
| Ostatnia aktywność | 50 | Ograniczenie celowe, wyświetlane jako ostatnie uruchomienia |
| JSON snapshot | 10 MiB uncompressed | Przerwij export i zachowaj poprzedni snapshot |

Limity należy zweryfikować na danych produkcyjnych. Nie wolno zwiększać ich bez pomiaru czasu zapytania, pamięci i końcowego rozmiaru JSON.

## 5. Atrybucja, prawa i prywatność

Przed dodaniem pola do snapshotu należy ustalić:
- czy rekord i konkretne pole są publiczne;
- czy evidence ma `rights_status = allowed`;
- czy źródło dopuszcza redystrybucję;
- czy polityka źródła jest zatwierdzona, jeśli model tego wymaga;
- czy wymagany tekst atrybucji jest dostępny i trafia do snapshotu;
- czy URL jest HTTPS/HTTP, bez credentials, query i fragmentów;
- czy lokalizacja jest publiczna i ma zatwierdzone współrzędne o znanej precyzji.

Nie publikować:
- surowych payloadów dostawców;
- tokenów, API keys, nagłówków Authorization, adresów e-mail kontaktowych ani ustawień backendu;
- dokładnych adresów ulicznych i prywatnych danych lokalizacyjnych;
- draftów newsroom, pending candidates, prywatnych notatek review i niezatwierdzonych relacji;
- pełnych treści wyjątków, stack trace'ów ani danych połączenia do bazy.

Każdy typ rekordu z wymaganym atrybutem musi zawierać jawny tekst atrybucji. Brak wymaganego tekstu oznacza odrzucenie rekordu lub przerwanie eksportu — nigdy domyślne dopisanie nazwy dostawcy.

## 6. Harmonogram i publikacja Pages

Docelowy harmonogram GitHub Actions: `*/30 * * * *`. Cron GitHub Actions jest best-effort, więc 30 minut to częstotliwość prób, a nie gwarantowany SLA ani potwierdzenie, że źródła opublikowały nowe dane.

Wymagany przepływ operacyjny:
1. Workflow pobiera latest `main` i używa dedykowanego sekretu backendowego.
2. Pobiera JSON przez HTTPS i token Bearer.
3. Sprawdza status HTTP, limit czasu, rozmiar, schemaVersion, kompletność sekcji, timestamp i rights marker.
4. Zapisuje last-known-good snapshot poza kodem aplikacji (dedykowana gałąź danych/artefakt wersjonowany).
5. Buduje statyczny artefakt z aktualnym snapshotem.
6. Waliduje wszystkie ścieżki, assets, manifest, Service Worker i 10 MiB limit.
7. Publikuje Pages dopiero po przejściu wszystkich bramek.
8. Aktualizuje last-known-good dopiero po pełnej walidacji snapshotu. Błędna nowa odpowiedź nigdy nie nadpisuje poprzedniej.
9. Synchronizuje workflowy poprzez jedną grupę `concurrency`; build push i cron nie mogą publikować w odwrotnej kolejności.
10. Zachowuje identyfikator snapshotu, generatedAt, czas deployu i status każdego modułu.

### Zachowanie przy awarii

| Problem | Wymagana reakcja |
| --- | --- |
| Backend niedostępny / timeout | Nie publikuj pustego ani niekompletnego snapshotu; użyj last-known-good tylko przed ustalonym progiem stale-age |
| Token wygasł / niepoprawny | Odrzuć eksport, bez retry z innym sekretem; alarm operatora |
| DB niedostępna | Zwróć 503, zachowaj poprzedni snapshot |
| Jedna sekcja query failed | Nie publikuj częściowego snapshotu |
| Prawa/atrybucja niekompletne | Nie eksportuj zakazanego rekordu; jeśli sekcja krytyczna utraciła kompletność, przerwij publikację |
| Niespójne paginowanie / zmiana total | W transakcji repeatable read powinno być stabilne; jeśli nie, przerwij |
| Snapshot > 10 MiB | Fail closed; nie kompresuj po cichu, żeby ominąć limit przeglądarki |
| Uszkodzony JSON / schema | Nie zastępuj ostatniej dobrej wersji |
| Pages deployment failure | Zachowaj poprzednio opublikowaną stronę i artefakt; zapisz run ID |
| Cron nie uruchomił się | Monitoruj wiek `generatedAt`; alarm po przekroczeniu progu stale-age |

Próg stale-age trzeba jawnie ustalić. Proponowany początkowy próg: 90 minut, ale zależy od tego, czy dane i backend mają realną potrzebę aktualizacji co 30 minut.

## 7. Testy przed uruchomieniem harmonogramu

### Testy jednostkowe eksportera
- poprawne mapowanie wszystkich 18 modułów;
- brak niezatwierdzonych/rights-blocked rekordów;
- brak wymaganej atrybucji -> rekord odrzucony;
- URL `javascript:`, `data:`, `file:`, credentials/query/fragment -> nie trafia do publicznego outputu;
- duplikat ID w paginacji -> export przerwany;
- zmiana `total` między stronami -> export przerwany;
- strona pusta przed osiągnięciem total -> export przerwany;
- rekordy `not_disclosed` nie są konwertowane na zero;
- brak/invalid timestamp -> export przerwany;
- przekroczenie limitu sekcji i 10 MiB -> export przerwany;
- brak sekcji obsługiwanej -> status `unsupported`, nie fałszywe `empty`.

### Testy integracyjne PostgreSQL
- snapshot w transakcji read-only i repeatable read;
- w trakcie eksportu równoległa zmiana rekordu nie powoduje mieszania wersji sekcji;
- fixture z rekordem allowed, pending, rejected, rights-blocked, source-disabled i attribution-required;
- powtórny eksport bez zmian daje ten sam zestaw danych (oprócz generatedAt / export ID);
- awaria query w połowie powoduje rollback i brak odpowiedzi partial.

### Testy GitHub Actions / Pages
- cron i workflow_dispatch korzystają z identycznej walidacji;
- concurrency blokuje równoległe deploye;
- backend 401/403/429/5xx/timeout zachowuje LKG;
- stary snapshot powyżej stale-age zatrzymuje publikację;
- Pages build nie działa bez testów runtime;
- Service Worker nie usuwa ostatniego dobrego cache przy błędnej aktualizacji.

## 8. Kolejność wdrożenia

1. **Ustalić kontrakt danych** — schema v2, 18 sekcji, status sekcji, data cutoff i atrybucja.
2. **Uzupełnić read-modele** — required attribution, public links, evidence/rights review i limity.
3. **Zaimplementować builder** — jedna transakcja read-only, repeatable read, stabilna paginacja i limity.
4. **Dodać chroniony endpoint** — token Bearer, brak CORS, no-store, bounded response.
5. **Dodać testy** — jednostkowe, PostgreSQL, regresyjne praw i błędów.
6. **Przygotować LKG storage** — gałąź danych/artefakt, brak bezpośredniej modyfikacji `main` przez cron.
7. **Dodać workflow schedule** — 30 minut, concurrency, retry ograniczone do błędów przejściowych, bez ponawiania 401/403.
8. **Dodać freshness UI** — generatedAt, age, status modułu, jawny stale/preview/unavailable.
9. **Uruchomić najpierw ręcznie** — porównać wynik z backendowymi API i przejrzeć publiczne pola.
10. **Włączyć cron dopiero po akceptacji** — monitorować wiek snapshotu, błędy exportu, rozmiar, deploy status i LKG fallback.

## 9. Stan na dzień audytu

- Static Pages UI, jeden public snapshot request, Service Worker i walidacja 10 MiB istnieją.
- UI zachowuje i wyświetla `generatedAt` dla `mode=published`; `static-preview` i `unavailable` są odrębne.
- Strona egzekwuje współrzędne WGS84, atrybucję mapy, text-only DOM popups i neutralizację formuł CSV.
- Istnieją publiczne read-modele dla wielu sekcji, ale nie wszystkie udostępniają kompletną atrybucję lub pełną semantykę modułu.
- Brakuje dedykowanego eksportera, tokenu, scheduler workflow, LKG storage i rzeczywistego odświeżania co 30 minut.
- Brakuje browser E2E na prawdziwym Chromium/Firefox/WebKit z testami mobile, offline update, XSS payloadami i klawiaturą.
- Nie uruchomiono eksportu na produkcyjnej bazie ani nie opublikowano jeszcze snapshotu `mode=published`.

**Nie włączaj harmonogramu, dopóki kontrakt v2, prawa, atrybucja, last-known-good i wszystkie testy nie przejdą.** Pusta lub częściowa strona jest lepsza niż opublikowanie danych, których prawa albo pochodzenie są niepewne.

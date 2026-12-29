---
title: "GAME INDUSTRY ATLAS — kompletna specyfikacja produktu i architektury"
aliases:
  - Game Industry Atlas
  - GIA PRD
  - Global Gaming Industry Platform
tags:
  - game-industry-atlas
  - prd
  - product-specification
  - open-source
  - game-database
  - dashboard
status: "rozszerzona specyfikacja produktu — przed implementacją"
version: "1.4.0"
created: 2026-12-29
updated: 2026-12-29
language: pl-PL
license-intent: AGPL-3.0
brand-logo: assets/game-industry-atlas-logo.webp
release-notes: "1.4.0 — audyt architektury, finalne decyzje dla MVP, model organizacji/studiów, prawa do danych, zabezpieczenia AI i zasady CI przed publikacją"
---

# GAME INDUSTRY ATLAS

> [!abstract] Oficjalny znak projektu
> ![[assets/game-industry-atlas-logo.webp|360]]
>
> Oryginalny plik znaku przekazany przez właściciela projektu. Wersja źródłowa jest przechowywana bez modyfikacji w `assets/game-industry-atlas-logo.webp`. W repozytorium aplikacji docelowa ścieżka produkcyjna: `apps/web/public/brand/game-industry-atlas-logo.webp`.

> [!summary] Wizja produktu
> **GAME INDUSTRY ATLAS** to otwarta, globalna platforma informacyjno-analityczna o branży gier komputerowych. Łączy interaktywną mapę firm i biur, katalog developerów i wydawców, encyklopedię gier, historię produkcji i aktualizacji, nagrody, sklepy i kanały dystrybucji, notowania giełdowe spółek powiązanych z gamingiem, wiarygodne dane finansowe, automatyczny newsroom oraz miesięczne raporty branżowe. Produkt ma działać jak profesjonalny dashboard, a nie klasyczna strona marketingowa.

**Hasło produktu:** *Explore the companies, games, people and business behind the global gaming industry.*



## Rejestr zmian dokumentu

| Wersja | Data | Zakres |
|---|---|---|
| 1.0.0 | 2026-12-29 | Bazowa koncepcja atlasu, firm, gier i mapy |
| 1.1.0 | 2026-12-29 | Stores & Distribution |
| 1.2.0 | 2026-12-29 | Internationalization i Languages |
| 1.3.0 | 2026-12-29 | Logo, giełdy i emitenci, nagrody, zapowiedzi, newsroom, raporty miesięczne, świeżość danych i niezawodność automatyzacji |

**Główna zasada:** każda informacja powinna mieć określone pochodzenie, datę, zakres, status wiarygodności i — gdy to wymagane — warunki licencyjne. System nie może przedstawiać szacunków jako faktów ani uzupełniać braków wymyślonymi danymi.

> [!important] Zasada aktualności
> Celem jest maksymalna możliwa aktualność danych, a nie nierealistyczna obietnica, że wszystkie informacje na świecie są dostępne w czasie rzeczywistym. Każda dziedzina ma własną politykę świeżości, a UI pokazuje stan `live`, `delayed`, `latest_available`, `stale`, `source_unavailable` lub `not_disclosed`. Źródła bez dostępu realtime nie mogą być prezentowane jako realtime. Szczegóły: [[#39. Live Data Operations — aktualność, automatyzacja i niezawodność]].

---

## Spis treści

1. [[#1. Cel dokumentu i decyzje produktowe]]
2. [[#2. Wizja, zakres i użytkownicy]]
3. [[#3. Główne moduły aplikacji]]
4. [[#4. Architektura informacji i routing]]
5. [[#5. Design system i kierunek UI]]
6. [[#6. UX — zachowanie dashboardu]]
7. [[#7. Global Atlas — mapa]]
8. [[#8. Companies — katalog przedsiębiorstw]]
9. [[#9. Geography — kraje, regiony i miasta]]
10. [[#10. Games Library — biblioteka gier]]
11. [[#11. Development History — historia powstawania]]
12. [[#12. Game Updates — aktualizacje i komunikaty]]
13. [[#13. Business & Financial Analytics]]
14. [[#14. Industry Analytics i Studio Network]]
15. [[#15. Industry Data Engine — import i synchronizacja]]
16. [[#16. AI — dozwolone zastosowania i ograniczenia]]
17. [[#17. Źródła danych i integracje]]
18. [[#18. Model danych i baza]]
19. [[#19. API i wyszukiwanie]]
20. [[#20. Skrypty, kolejki i harmonogramy]]
21. [[#21. Open source, licencje i społeczność]]
22. [[#22. Bezpieczeństwo i prywatność]]
23. [[#23. Wydajność, dostępność i responsywność]]
24. [[#24. Testowanie i kontrola jakości]]
25. [[#25. Deployment, monitoring i kopie zapasowe]]
26. [[#26. MVP i roadmapa]]
27. [[#27. Ryzyka i działania ograniczające]]
28. [[#28. Kryteria akceptacji produktu]]
29. [[#29. Pierwsze zadania przed implementacją]]
30. [[#30. Słownik pojęć]]
31. [[#31. Źródła i dokumentacja referencyjna]]
32. [[#32. Stores & Distribution — sklepy, dystrybucja i prowizje]]
33. [[#33. Internationalization i Languages — języki, lokalizacja i obsługa regionalna]]
34. [[#34. Public Companies & Market Intelligence — giełdy, notowania i kondycja spółek]]
35. [[#35. Awards & Recognition — nagrody, nominacje i historia wyróżnień]]
36. [[#36. Game Announcements Discovery — wykrywanie zapowiedzi i nowych gier]]
37. [[#37. GIA Newsroom — zautomatyzowany blog i redakcja branżowa]]
38. [[#38. Monthly Industry Reports — cykliczne raporty branżowe]]
39. [[#39. Live Data Operations — aktualność, automatyzacja i niezawodność]]
40. [[#40. Brand Identity & Logo — znak, warianty i użycie w aplikacji]]
41. [[#41. GitHub Operations — repozytorium, CI/CD i automatyzacja rozwoju]]
42. [[#42. Rozszerzony model danych, API i kryteria akceptacji nowych modułów]]
43. [[#43. Audyt końcowy i decyzje przed rozpoczęciem implementacji]]

---

# 1. Cel dokumentu i decyzje produktowe

Ten dokument jest bazową specyfikacją produktu (PRD), UX, architektury technicznej, modelu danych, automatyzacji i polityki danych. Ma służyć jako punkt odniesienia podczas projektowania, implementacji, testowania i rozwijania projektu.

Nie jest to jeszcze implementacja ani gwarancja, że każde zewnętrzne źródło udostępnia wszystkie wymienione dane. Tam, gdzie dostępność danych zależy od dostawcy, warunków API lub praw do materiałów, opisano ograniczenia i wymagany sposób postępowania.

## 1.1. Ustalone decyzje

| Obszar | Decyzja bazowa |
|---|---|
| Typ produktu | Globalny dashboard / platforma danych o branży gier |
| Główna część ekranu startowego | Interaktywna mapa świata |
| Podział przedsiębiorstw | Osobne katalogi Developers i Publishers, wspólne rekordy firm |
| Geografia | Świat → kontynent → państwo → region → miasto → lokalizacja biura |
| Biblioteka gier | Pełnoprawny moduł, nie dodatek |
| Stores & Distribution | Osobny katalog sklepów, platform, retailerów i usług subskrypcyjnych |
| Ceny i prowizje | Stawki z okresem obowiązywania, zakresem, podstawą naliczania i źródłem; poufne umowy nie są zgadywane |
| Dane finansowe | Tylko jawne i źródłowo potwierdzone albo wyraźnie oznaczone estymacje |
| Spółki giełdowe | Osobny moduł issuer/security/listing; spółka gamingowa może być prywatna, a jej właściciel publicznie notowany |
| Notowania | Tylko z oficjalnego/licencjonowanego źródła; jawny status realtime/delayed/EOD i timestamp |
| Awards & Recognition | Osobna baza programów, edycji, kategorii, nominacji, finalistów i zwycięzców z archiwami rocznymi |
| Game Announcements | Wieloźródłowe wykrywanie zapowiedzi; rekord kandydujący, dopasowanie encji, walidacja i historia statusu |
| GIA Newsroom | Automatyczny monitoring i przygotowanie draftów; publikacja po kontroli źródeł i zasad redakcyjnych |
| Monthly Reports | Raporty tworzone z zamrożonych snapshotów danych, z metodologią, cutoffem i historią korekt |
| Aktualność | Źródłowe SLA i widoczny freshness state; bez udawania realtime, gdy źródło go nie oferuje |
| Logo | Oryginalny znak użytkownika w `assets/game-industry-atlas-logo.webp`; asset dołączany do paczki Obsidiana i repozytorium |
| Automatyzacja | Cykliczne collectory, walidacja, deduplikacja, kolejka przeglądu |
| AI | Asystent przetwarzania i wyszukiwania, nie źródło faktów |
| UI | Profesjonalny, spokojny dark dashboard w czerni, bieli i czerwieni |
| Kod | Publiczne repozytorium, proponowana licencja AGPL-3.0 |
| Wdrożenie | Self-hosting przez Docker; bez obowiązkowego zamkniętego dostawcy |
| Języki interfejsu | Architektura wielojęzyczna od początku; angielski (`en`) jako język bazowy, polski (`pl`) jako pierwszy dodatkowy; docelowo szeroki zestaw popularnych języków oraz katalog zgodny z BCP 47 |
| Języki danych gier | Osobne dane o języku interfejsu gry, pełnym audio, napisach i tłumaczeniu strony sklepu; nie utożsamiać ich z językiem dashboardu |
| Regionalizacja | Locale BCP 47, formaty dat/liczb/walut, strefy czasowe, RTL i warianty regionalne |

## 1.2. Najważniejsza decyzja architektoniczna

**Jedna kanoniczna baza danych, wiele powiązanych widoków.** Mapa, profile firm, katalogi, profile gier, historia aktualizacji i analityka nie mogą mieć osobnych, niezależnych kopii informacji.

Przykładowa ścieżka eksploracji:

`Gra → Developer → Profil firmy → Lokalizacja biura → Miasto → Państwo → Inne firmy i gry w tym regionie`.

## 1.3. Terminologia

- **Company** — podmiot gospodarczy lub organizacja.
- **Studio** — jednostka organizacyjna tworząca gry; może być marką lub częścią spółki.
- **Brand** — marka używana publicznie.
- **Developer** — rola przedsiębiorstwa lub studia w produkcji gry.
- **Publisher** — rola w wydawaniu gry.
- **Office / Location** — fizyczne biuro o określonym poziomie dokładności.
- **Game** — główny rekord produkcji, niezależny od konkretnego wydania platformowego.
- **Release** — wydanie gry na określonej platformie, w regionie i dacie.
- **Update** — komunikat lub aktualizacja gry pochodząca ze źródła.
- **Metric** — zmierzona lub oszacowana wartość z jednostką, okresem i źródłem.

---

# 2. Wizja, zakres i użytkownicy

## 2.1. Wizja

Zbudować możliwie kompletny i regularnie aktualizowany atlas globalnej branży gier, pozwalający odkrywać:

- gdzie działają developerzy i wydawcy;
- jakie przedsiębiorstwa tworzą i wydają konkretne gry;
- jakie relacje właścicielskie i projektowe łączą firmy;
- jak powstawały gry i jak rozwijały się po premierze;
- jakie wyniki sprzedażowe i finansowe zostały publicznie ujawnione;
- jak zmienia się branża w czasie.
- które przedsiębiorstwa i ich spółki nadrzędne są notowane na giełdach oraz jak zmieniają się ich notowania i opublikowane wyniki;
- jakie nagrody otrzymują gry, studia, wydawcy, zespoły i osoby z branży — rok po roku;
- jakie gry są oficjalnie zapowiadane, kto je tworzy i jak zmieniają się ich daty premier;
- jakie istotne informacje pojawiają się w branży oraz co wynika z miesięcznych, opartych na źródłach raportów.

## 2.2. Grupy użytkowników

| Użytkownik | Potrzeba | Główne moduły |
|---|---|---|
| Gracz / osoba zainteresowana branżą | Odkrywanie studiów, gier i historii | Mapa, Games Library, Companies |
| Student / badacz | Weryfikowalne informacje i źródła | Profile, Timeline, Sources, Analytics |
| Osoba szukająca studia lub wydawcy | Wyszukiwanie według kraju, miasta i specjalizacji | Countries, Developers, Publishers |
| Deweloper / osoba z branży | Poznawanie rynku i firm | Studio Network, Company Profiles |
| Contributor | Zgłaszanie braków i poprawek | Suggest an Entry, Review Queue |
| Reviewer / administrator | Weryfikacja jakości danych | Admin Panel, Data Updates |

## 2.3. Zakres

**W zakresie produktu:** firmy zajmujące się tworzeniem, współtworzeniem, portowaniem, wydawaniem lub wspieraniem gier komputerowych i wideo. Biblioteka obejmuje gry i ich wydania, dodatki oraz relacje z przedsiębiorstwami.

**Poza podstawowym zakresem MVP:** katalog wszystkich osób zatrudnionych w branży, profile prywatnych osób, forum, komentarze społeczności, prowadzenie własnego sklepu przez GAME INDUSTRY ATLAS, obsługa płatności i sprzedaż/pośrednictwo w kluczach. Katalogowanie zewnętrznych sklepów, listingów gier, publicznych prowizji, cen i kanałów dystrybucji jest natomiast częścią zakresu produktu. Poza zakresem pozostają również rankingi popularności bez metodologii oraz automatyczne szacowanie nieujawnionych przychodów.

## 2.4. Kryterium włączenia firmy

Firma może zostać dodana, gdy istnieje wiarygodne potwierdzenie, że prowadzi lub prowadziła działalność związaną z grami. Może to być oficjalna strona, raport, wpis w uznanej bazie branżowej, wiarygodna dokumentacja gry albo inny udokumentowany materiał.

Nie należy automatycznie dodawać każdej firmy IT, agencji reklamowej, sklepu, studia animacji czy freelancera bez potwierdzenia działalności związanej z grami.

## 2.5. Granice kompletności

Nie należy obiecywać dosłownie wszystkich przedsiębiorstw świata. Celem jest **globalny katalog rekordów, które udało się zidentyfikować i odpowiednio udokumentować**. Każdy kraj i źródło może mieć inną kompletność.

---

# 3. Główne moduły aplikacji

## 3.1. Discover

- **Explore Map** — globalna mapa przedsiębiorstw i biur.
- **Developers** — katalog firm/studiów tworzących gry.
- **Publishers** — katalog wydawców.
- **Countries** — katalog państw i przegląd regionalny.
- **Cities** — katalog miast z lokalizacjami firm.
- **Markets & Listed Companies** — emitenci, giełdy, tickery, papiery wartościowe, notowania i raporty spółek gamingowych oraz ich właścicieli.

## 3.2. Game Database

- **Games Library** — wyszukiwarka i katalog gier.
- **Release Calendar** — premiery i wydania.
- **Game Updates** — aktualizacje i oficjalne komunikaty.
- **Franchises** — serie i uniwersa.
- **Platforms** — platformy sprzętowe i systemy.
- **Stores & Distribution** — sklepy, listingi gier, ceny regionalne, promocje, modele dystrybucji i publicznie znane warunki komercyjne.
- **Where to Buy** — porównanie dostępności i cen gry w sklepach/regionach z wyraźnym oznaczeniem autoryzacji sprzedawcy.
- **Awards & Recognition** — pełna historia nagród i nominacji gier, studiów, publisherów, zespołów i osób.
- **Announcements** — potwierdzone zapowiedzi, nadchodzące gry, opóźnienia, zmiany dat i anulowania.

## 3.3. Analytics

- **Industry Overview** — statystyki bazy i branży.
- **Studio Network** — relacje między firmami.
- **Financial Insights** — publiczne dane finansowe i metryki.
- **Industry Timeline** — historyczne wydarzenia branżowe.
- **Markets & Listed Companies** — analiza spółek notowanych, ich wyników operacyjnych i zmian giełdowych.
- **Awards Overview** — zestawienia nagród według gry, studia, kategorii, programu i roku.
- **Monthly Industry Reports** — comiesięczne podsumowania rynku, nowych gier, wyników, nagród i zmian w firmach.

## 3.4. System

- **Data Updates** — status synchronizacji i kolejki danych.
- **Data Sources** — rejestr źródeł i licencji.
- **Open Source** — repozytorium, dokumentacja, licencja i roadmapa.
- **Settings** — język interfejsu, preferencje regionalne, formaty dat/liczb, wygląd i ustawienia użytkownika.
- **Languages & Localization** — rejestr języków, status tłumaczeń UI i obsługa języków w grach, sklepach oraz opisach.
- **Admin** — osobny obszar zarządzania, niewidoczny dla zwykłych użytkowników.
- **GIA Newsroom** — automatyczny monitoring źródeł, grupowanie historii, drafty artykułów i kontrola publikacji.
- **Editorial Calendar** — kolejka tematów, raportów, zapowiedzi, nagród i materiałów do weryfikacji.

---

# 4. Architektura informacji i routing

Proponowane ścieżki URL (mogą zostać doprecyzowane przy implementacji). Wszystkie widoki publiczne powinny obsługiwać prefiks locale, np. `/en/atlas`, `/pl/atlas`, `/de/games`; kanoniczne identyfikatory i slugi encji pozostają stabilne niezależnie od języka. Zasady routingu opisano w rozdziale 33.

| Widok | Przykładowa ścieżka |
|---|---|
| Mapa | `/atlas` |
| Developerzy | `/companies/developers` |
| Wydawcy | `/companies/publishers` |
| Profil firmy | `/companies/{slug}` |
| Państwa | `/countries` |
| Profil państwa | `/countries/{iso2}` |
| Miasto | `/cities/{slug}` |
| Biblioteka gier | `/games` |
| Profil gry | `/games/{slug}` |
| Aktualizacje | `/updates` |
| Kalendarz premier | `/releases` |
| Franczyzy | `/franchises` |
| Katalog sklepów | `/stores` |
| Profil sklepu | `/stores/{slug}` |
| Dostępność gry w sklepach | `/games/{slug}/stores` |
| Porównanie sklepów | `/stores/compare` |
| Giełdy i spółki notowane | `/markets` |
| Profil papieru wartościowego | `/markets/securities/{exchange}/{ticker}` |
| Profil emitenta | `/issuers/{slug}` |
| Nagrody | `/awards` |
| Program nagród | `/awards/{program}` |
| Edycja nagród | `/awards/{program}/{year}` |
| Zapowiedzi gier | `/announcements` |
| Kalendarz premier | `/releases` |
| Newsroom | `/news` |
| Artykuł GIA | `/news/{slug}` |
| Raporty miesięczne | `/reports` |
| Raport za miesiąc | `/reports/monthly/{yyyy-mm}` |
| Analityka | `/analytics` |
| Graf powiązań | `/network` |
| Źródła danych | `/data-sources` |
| O projekcie | `/open-source` |
| Panel administracyjny | `/admin/*` |

## 4.1. Globalny pasek wyszukiwania

Dostępny z każdego widoku, skrót `Ctrl+K` / `Cmd+K`. Wyszukiwanie obejmuje firmy, gry, państwa, miasta, franczyzy, platformy i aktualizacje.

Wyniki są grupowane według rodzaju encji. Każdy rezultat ma nazwę, typ, kontekst i link do profilu. Wyszukiwarka musi rozpoznawać aliasy, alternatywne nazwy i typowe literówki.

## 4.2. Stan widoku w URL

Filtry, sortowanie, strona wyników i stan wybranego obszaru mapy powinny być serializowane w query params tam, gdzie jest to użyteczne. Pozwala to odświeżyć stronę i udostępnić konkretny widok.

Przykład koncepcyjny:

`/atlas?country=PL&type=developer&status=active&view=density`.

Nie należy umieszczać w URL sekretów, tokenów ani prywatnych danych.

---

# 5. Design system i kierunek UI

## 5.1. Kierunek

**Premium dark data dashboard.** Profesjonalny, spokojny, uporządkowany interfejs. Nie ma wyglądać jak neonowy portal gamingowy, landing page, panel AI ani gotowy szablon administracyjny bez własnej tożsamości.

## 5.2. Paleta

| Token | Kolor | Zastosowanie |
|---|---|---|
| `--background` | `#09090B` | Tło aplikacji |
| `--sidebar` | `#111114` | Sidebar |
| `--surface` | `#18181B` | Karty i panele |
| `--surface-elevated` | `#202024` | Menu, dialogi i elementy nad warstwą |
| `--border` | `#2A2A30` | Separatory i obramowania |
| `--text-primary` | `#F4F4F5` | Główny tekst |
| `--text-secondary` | `#A1A1AA` | Tekst pomocniczy |
| `--accent` | `#D92D32` | Aktywne elementy i główne CTA |
| `--accent-hover` | `#B9232A` | Hover czerwonych elementów |
| `--success` | `#22A06B` | Potwierdzony sukces |
| `--warning` | `#D89B35` | Ostrzeżenie / wymaga uwagi |
| `--danger` | `#DC4545` | Błąd / niebezpieczna operacja |
| `--info` | `#6B9BD2` | Neutralna informacja |

Czerwień jest akcentem, nie kolorem wszystkich elementów. Statusy muszą mieć również tekst i ikonę, nie mogą być rozpoznawalne wyłącznie po kolorze.

## 5.3. Typografia

- Preferowany krój: Geist Sans lub Inter.
- Tekst podstawowy: 14–16 px.
- Opisy drugorzędne: 12–13 px.
- Nagłówki sekcji: 18–24 px.
- Tytuły profili: 24–32 px, zależnie od widoku.
- Liczby i metryki: wyrównanie cyfr tabularnych.

Nie używać wielu rodzin fontów ani nadmiernych rozmiarów nagłówków.

### Znak i branding

- Oficjalnym assetem źródłowym jest `assets/game-industry-atlas-logo.webp` (plik przekazany przez właściciela projektu).
- W repozytorium aplikacji przechowywać go w `apps/web/public/brand/game-industry-atlas-logo.webp`.
- Nie przerysowywać, nie zmieniać proporcji, nie dodawać cieni ani gradientów i nie usuwać pikselowej faktury bez odrębnej akceptacji właściciela.
- Oryginalna wersja jest jasnym znakiem na czarnym tle; najlepiej sprawdza się na ciemnym sidebarze, ekranie startowym, README i stronie Open Source.
- Nie używać pełnego, szczegółowego znaku w rozmiarze, w którym staje się nieczytelny. Do małych rozmiarów przygotować osobny wariant ikony/favikony na podstawie zaakceptowanego mastera.
- Wariant poziomy z wordmarkiem, wariant monochromatyczny na jasne tło i favicon są osobnymi deliverables; nie generować ich automatycznie przez zniekształcenie pliku źródłowego.
- W Obsidianie logo wyświetla się przez `![[assets/game-industry-atlas-logo.webp|360]]`.

## 5.4. Komponenty

- Zaokrąglenia: zwykle 8–12 px.
- Przyciski: spójne warianty primary, secondary, ghost i destructive.
- Ikony: Lucide, konsekwentny rozmiar i grubość linii.
- Obramowania: cienkie, subtelne.
- Cienie: oszczędne, głównie dla dialogów i menu.
- Animacje: krótkie, zwykle 150–200 ms; respektować `prefers-reduced-motion`.
- Brak automatycznie odtwarzanych animacji i niepotrzebnych efektów tła.

## 5.5. Repozytoria UI jako wzorce

Nie kopiować całych produktów. Wykorzystać komponenty i wzorce, po czym stworzyć spójny system własny.

| Repozytorium | Rola |
|---|---|
| [Kiranism / next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter) | Bazowy układ dashboardu, tabele, filtry, formularze i wzorce pobierania danych |
| [satnaing / shadcn-admin](https://github.com/satnaing/shadcn-admin) | Sidebar, command search, responsywność i dostępność |
| [shadcn-ui / ui](https://github.com/shadcn-ui/ui) | Konfigurowalne, dostępne komponenty UI |
| [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) | Silnik mapy |
| [visgl / react-map-gl](https://github.com/visgl/react-map-gl) | Integracja MapLibre z React |
| [TanStack Table](https://github.com/TanStack/table) | Zaawansowane tabele danych |

**Reguła licencyjna:** przed skopiowaniem pliku lub komponentu sprawdzić licencję konkretnego repozytorium i zachować wymagane notices. Nie zakładać, że wszystkie assety, obrazy demonstracyjne i zasoby repozytorium mają tę samą licencję co kod.

---

# 6. UX — zachowanie dashboardu

## 6.1. Układ desktopowy

Wartości startowe do prototypowania, nie sztywne reguły:

| Obszar | Docelowy rozmiar |
|---|---:|
| Sidebar | 232–248 px |
| Topbar | 60–68 px wysokości |
| Panel filtrów | 240–280 px |
| Panel szczegółów | 320–360 px |
| Główny obszar | Elastyczny |

Sidebar można zwinąć. Panele filtrów i szczegółów można otwierać i zamykać. Główny obszar powinien wykorzystywać dostępną przestrzeń.

## 6.2. Mobile i tablet

- Sidebar zmienia się w wysuwane menu lub dolną nawigację dla najważniejszych sekcji.
- Mapa zajmuje główny obszar, a filtry są pokazywane w sheet / bottom sheet.
- Panel firmy lub miasta otwiera się jako osobny ekran albo dolny panel.
- Tabele zamieniają się w czytelne listy lub przewijane, kontrolowane widoki.
- Nie wolno po prostu pomniejszyć desktopowego układu.

## 6.3. Stany każdego widoku

Każdy ekran i komponent danych musi mieć:

- Loading / skeleton.
- Success.
- Empty state — brak wyników.
- Error — błąd pobierania.
- Partial data — niepełne dane.
- Stale data — ostatnie dane są dostępne, ale źródło nie zostało niedawno sprawdzone.
- Permission / unavailable — brak dostępu lub brak źródła.

## 6.4. Nawigacja i interakcje

- Breadcrumbs na profilach i w hierarchii geograficznej.
- Widoczny stan aktywnej sekcji.
- Zachowanie scroll position przy powrocie z profilu, jeśli to możliwe.
- Linki do powiązanych encji.
- Klikalne wiersze z jasnym affordance.
- Tooltips tylko dla nieoczywistych ikon i skrótów.
- Brak przycisków, które nie wykonują obiecanej akcji.

---

# 7. Global Atlas — mapa

## 7.1. Technologia

MapLibre GL JS jako silnik mapy, `react-map-gl` jako warstwa integracyjna dla React. Wygląd mapy powinien korzystać z własnego, ciemnego stylu lub licencjonowanego stylu/dostawcy kafelków. MapLibre nie dostarcza automatycznie wszystkich danych mapowych ani hostingu kafelków.

## 7.2. Poziomy przybliżenia

| Poziom | Co pokazać |
|---|---|
| Cały świat | Zagęszczenie, liczbę lokalizacji lub klastry |
| Kontynent | Skupiska państw i główne ośrodki |
| Państwo | Miasta i agregaty lokalizacji |
| Miasto | Firmy i znane biura |
| Okolica | Zweryfikowany adres, budynek i logotypy |

Dokładny próg zoomu ustalić po testach czytelności i wydajności.

## 7.3. Typy znaczników

- **Cluster** — skupisko lokalizacji; kliknięcie przybliża lub pokazuje listę.
- **Company marker** — lokalizacja firmy.
- **Headquarters** — potwierdzona siedziba główna.
- **Branch / Office** — oddział lub biuro.
- **City-level marker** — informacja znana tylko na poziomie miasta.

Jeżeli wiele firm znajduje się pod tym samym adresem, mapa ma pokazać jeden znacznik adresu z listą firm. Nie wolno rozrzucać punktów losowo wokół budynku.

## 7.4. Filtry mapy

**Geography:** continent, country, region, city, radius.

**Company role:** developer, publisher, both.

**Location:** headquarters, branch, office, city-level, remote / online-only.

**Status:** active, acquired, merged, closed, unknown.

**Data quality:** verified exact address, city-level, unverified location.

Przełączniki: show logos, show labels, cluster points, density view, show only selected companies.

## 7.5. Interakcje

- Hover: krótki podgląd nazwy i rodzaju lokalizacji.
- Click: panel szczegółów.
- Click cluster: przybliżenie albo lista firm w obszarze.
- Zoom controls i reset view.
- Przesuwanie mapy.
- Synchronizacja z filtrami katalogów.
- Zachowanie filtrów podczas przechodzenia do profilu.
- Udostępnialny URL z parametrami widoku.

## 7.6. Technika renderowania

Nie wysyłać wszystkich lokalizacji świata do przeglądarki jako ogromnego GeoJSON przy każdym otwarciu widoku. Wraz ze wzrostem danych stosować:

- zapytania po bounding box;
- klastrowanie po stronie mapy lub serwera;
- paginację / limity dla paneli list;
- cache agregatów;
- kafelki wektorowe lub kontrolowane endpointy GeoJSON;
- osobne indeksy przestrzenne PostGIS.

Dane opisowe firmy nie powinny być w całości kopiowane do właściwości mapowych. Mapa potrzebuje przede wszystkim identyfikatora, geometrii i kilku krótkich pól.

## 7.7. Dokładność lokalizacji

- `exact` — potwierdzony adres i współrzędne.
- `building` — potwierdzony budynek, bez pełnego adresu.
- `city` — tylko miasto.
- `country` — tylko państwo.
- `remote` — brak potwierdzonego biura; firma działa zdalnie lub nie publikuje adresu.
- `unknown` — brak danych.

Nie wolno umieszczać pinezki na przypadkowym punkcie miasta i przedstawiać jej jako biura firmy.

## 7.8. Źródła mapy i geokodowanie

- OSM może dostarczać dane mapowe na warunkach ODbL i z odpowiednią atrybucją.
- Publiczne serwery kafelków OSM nie są nieograniczonym CDN-em; trzeba przestrzegać cache, attribution i polityki użycia.
- Publiczny Nominatim ma limity i ograniczenia dotyczące bulk geocodingu; nie używać go do regularnego masowego geokodowania tysięcy rekordów.
- Dostawca kafelków/geokodowania powinien być konfigurowalny, aby można było go zmienić bez przebudowy aplikacji.

---

# 8. Companies — katalog przedsiębiorstw

## 8.1. Rozdzielenie podmiotu, studia i marki

Jedna firma może mieć kilka marek i studiów oraz pełnić więcej niż jedną rolę. W bazie nie wolno tworzyć kopii rekordu tylko dlatego, że firma pojawia się w katalogu developerów i wydawców.

Przykład: jeden rekord przedsiębiorstwa może posiadać role `developer` i `publisher`, kilka lokalizacji, wiele gier i relację z firmą nadrzędną.

## 8.2. Pola profilu

- Nazwa kanoniczna.
- Alternatywne nazwy / aliasy.
- Slug.
- Rodzaj podmiotu: company, studio, brand, division — jeśli potwierdzony.
- Logo i źródło assetu.
- Krótki opis.
- Oficjalna strona.
- Status.
- Data założenia z dokładnością daty.
- Kraj rejestracji, jeśli znany.
- Siedziba i oddziały.
- Spółka nadrzędna.
- Powiązane marki i studia.
- Role: developer, publisher, porting, support, co-development.
- Gry i wydania.
- Historia działalności.
- Publiczne raporty finansowe.
- Źródła i historia zmian.

## 8.3. Zakładki profilu

1. **Overview** — nazwa, logo, opis, role, status, podstawowe informacje.
2. **About** — historia firmy i ważne wydarzenia.
3. **Locations** — headquarters, oddziały i biura.
4. **Games** — produkcje i role w każdej produkcji.
5. **Network** — relacje właścicielskie i współpraca.
6. **Financials** — wyłącznie dostępne publiczne dane.
7. **Timeline** — historia firmy.
8. **Sources** — rejestr dowodów, licencji i weryfikacji.

## 8.4. Kategorie firm

Kategorie nie mogą mieszać wielkości z zakresem działalności.

**Role:** developer, publisher, co-developer, porting, support, middleware / technology — tylko jeżeli katalog będzie obejmował także dostawców technologii.

**Scale:** indie, small, medium, large / AAA — tylko jako przybliżona klasyfikacja z metodologią i źródłem; nie jako obiektywny fakt, jeśli brak danych.

**Specialization:** PC, console, mobile, VR/XR, serious games, co-development, porting, live operations itd.

W MVP wystarczy rola, państwo, miasto i status firmy. Rozbudowane kategorie dodawać dopiero, gdy istnieją wiarygodne dane.

---

# 9. Geography — kraje, regiony i miasta

## 9.1. Hierarchia

`World → Continent → Country → Administrative Region → City → Office / Building`.

Nie wszystkie rekordy będą miały wszystkie poziomy. Model powinien pozwalać na brak regionu lub dokładnego adresu.

## 9.2. Country Explorer

Każdy kraj otrzymuje widok zawierający:

- nazwę i flagę;
- kod ISO 3166-1 alpha-2 / alpha-3;
- kontynent / region geograficzny;
- mapę kraju;
- liczbę rekordów firm, studiów i lokalizacji;
- miasta z największą liczbą zarejestrowanych firm;
- listę developerów i publisherów;
- nowe i zaktualizowane rekordy;
- jakość i kompletność danych;
- źródła danych.

Statystyki opisują stan naszej bazy, a nie rzeczywistą wielkość krajowego rynku, o ile nie ma osobnego, wiarygodnego badania rynku.

## 9.3. City Explorer

Profil miasta: mapa, liczba znanych przedsiębiorstw i lokalizacji, lista firm, lokalizacje biur, podział ról i ostatnie zmiany. Nie pokazywać dokładnych adresów, jeśli źródła ich nie potwierdzają.

## 9.4. Nearby Studios

Użytkownik może wpisać miasto, adres publicznego miejsca lub przesunąć punkt na mapie i ustawić promień. Nie trzeba automatycznie pobierać dokładnej lokalizacji użytkownika.

---

# 10. Games Library — biblioteka gier

## 10.1. Cel

Games Library jest pełnoprawną encyklopedią gier, połączoną z firmami, platformami, franczyzami, premierami, aktualizacjami, historią produkcji i danymi biznesowymi.

## 10.2. Główne widoki

- All Games.
- Recently Released.
- Upcoming Releases.
- Recently Updated.
- Update History.
- Franchises & Series.
- DLC & Expansions.
- Platforms.

## 10.3. Pola gry

- Kanoniczny tytuł i aliasy.
- Slug.
- Opisy i oficjalne tytuły lokalizowane z oznaczeniem języka, regionu, pochodzenia i statusu tłumaczenia.
- Typ: full game, expansion, DLC, remake, remaster, demo — zgodnie z definicją katalogu.
- Okładka, logo i materiały promocyjne z rejestrem praw.
- Gatunki i tematy.
- Platformy.
- Tryby rozgrywki, gdy dostępne.
- Franczyza / seria.
- Silnik, jeżeli potwierdzony.
- Developerzy, wydawcy, porting i supporting companies.
- Daty premier z dokładnością daty i regionem.
- Status: announced, in development, early access, released, cancelled, delisted — tylko gdy potwierdzony.
- Oficjalna strona i kanały komunikacji.
- Historia aktualizacji.
- Historia produkcji.
- Metryki i dane biznesowe.
- Źródła i historia zmian.

## 10.4. Profile gry — zakładki

| Zakładka | Zawartość |
|---|---|
| Overview | Opis, grafika, daty i podstawowe informacje |
| Development | Historia powstawania i kamienie milowe |
| Releases | Daty premier według platform i regionów |
| Updates | Patche, hotfixy, DLC, komunikaty |
| Commercial | Sprzedaż, kopie, przychody, estymacje |
| Financials | Budżet, koszty, wynik finansowy — gdy dostępny |
| Companies | Developerzy, wydawcy i współtwórcy |
| Franchise | Powiązane gry |
| Media | Grafiki, okładki, materiały promocyjne |
| Sources | Źródła, wiarygodność i daty weryfikacji |

## 10.5. Releases i platformy

Nie traktować jednej gry jako jednej daty premiery. Osobny rekord `game_release` powinien opisywać platformę, region, edycję, typ wydania i datę. Należy odróżniać:

- announcement date;
- early access date;
- full release date;
- platform release date;
- regional release date;
- re-release / remaster / remake.

Daty nieprecyzyjne muszą być przechowywane z informacją o precyzji, np. rok lub miesiąc, a nie sztucznie zmieniane na konkretny dzień.

## 10.6. Relacje gier

`sequel`, `prequel`, `spin-off`, `remake`, `remaster`, `expansion`, `same_franchise`, `shared_universe`. Każda relacja musi mieć źródło i nie może być automatycznie zgadywana tylko na podstawie podobnej nazwy.

---

# 11. Development History — historia powstawania gier

Każda gra może mieć chronologię udokumentowanych wydarzeń:

- Concept.
- Pre-production.
- Prototyping.
- Production start.
- Announcement.
- Alpha / Beta — jeżeli publicznie potwierdzone.
- Delay / change of release date.
- Release.
- Post-launch development.
- Expansions and DLC.
- End of support / cancellation — tylko gdy potwierdzone.

## 11.1. Pola wydarzenia

- Typ wydarzenia.
- Tytuł.
- Opis.
- Data / zakres dat.
- Precyzja daty.
- Źródła.
- Cytowany fragment lub krótki dowód, jeśli warunki źródła pozwalają.
- Powiązany developer / publisher / release.
- Status weryfikacji.

## 11.2. Materiały zza kulis

Można linkować do oficjalnych dzienników developerskich, wywiadów, prezentacji i materiałów promocyjnych. Nie wolno kopiować całych artykułów, filmów, grafik ani długich fragmentów tekstu bez odpowiednich praw.

## 11.3. AI-generated development summary

W przyszłości można generować skrót historii na podstawie zatwierdzonych wydarzeń i źródeł. Taki tekst musi być oznaczony jako opracowanie automatyczne i mieć linki do źródeł. Nie może dodawać wydarzeń, dat ani przyczyn, których nie ma w materiałach źródłowych.

---

# 12. Game Updates — aktualizacje i komunikaty

## 12.1. Typy wpisów

- Patch.
- Hotfix.
- Major Update.
- Content Update.
- DLC / Expansion.
- Event.
- Official Announcement.
- Release Notice.
- Maintenance Notice.
- Other News.

Nie każdy wpis Steam News jest patchem. Klasyfikacja musi rozróżniać aktualizację gry od zwykłego komunikatu.

## 12.2. Pola wpisu

- game_id;
- title;
- category;
- version, jeśli dostępna;
- published_at — data publikacji źródłowej;
- detected_at — data wykrycia przez system;
- imported_at — data zapisu;
- source_updated_at — jeśli źródło udostępnia;
- platform / release;
- source URL;
- krótki opis;
- język publikacji / treści;
- status weryfikacji.

## 12.3. Global Updates Feed

Jeden widok agreguje aktualizacje wszystkich gier. Filtry: gra, developer, publisher, platforma, typ, przedział dat, język i źródło.

## 12.4. Daty

Nie utożsamiać:

- Published At — kiedy autor opublikował wpis;
- Detected At — kiedy kolektor wykrył wpis;
- Imported At — kiedy rekord trafił do bazy;
- Last Synced At — kiedy źródło było ostatnio sprawdzone.

Daty i godziny przechowywać w UTC, a prezentować według strefy użytkownika.

---

# 13. Business & Financial Analytics

## 13.1. Podział

- **Game Commercial Performance** — wyniki konkretnej gry.
- **Company Financials** — finanse przedsiębiorstwa lub grupy kapitałowej.

Nigdy nie utożsamiać danych całej grupy z wynikiem jednej gry.

## 13.2. Metryki gier

- Copies sold / units sold.
- Units shipped.
- Activations.
- Owners estimate.
- Player count.
- Gross revenue.
- Net revenue.
- DLC revenue.
- Refunds.
- Average selling price.
- Budget.
- Development costs.
- Marketing costs.
- Operating costs.
- Profit / loss.
- ROI.

**Te metryki nie są zamienne.** Liczba właścicieli nie jest liczbą sprzedanych kopii. Liczba aktywacji nie jest automatycznie liczbą transakcji. Egzemplarze wysłane do kanałów sprzedaży nie są tym samym co egzemplarze kupione przez graczy.

## 13.3. Metryki firm

- Revenue.
- Net income.
- Operating income.
- Operating expenses.
- R&D / development expenses.
- Marketing expenses.
- Investments.
- Acquisitions.
- Employee count, gdy ujawniony.
- Annual and quarterly reports.

## 13.4. Zasady prezentacji finansów

Każda metryka musi posiadać:

1. nazwę i definicję;
2. wartość i jednostkę;
3. walutę, jeśli dotyczy;
4. okres lub zakres dat;
5. podmiot / grę / region / platformę, których dotyczy;
6. źródło;
7. datę publikacji i pobrania;
8. typ wartości: reported, calculated lub estimated;
9. metodologię, jeśli wartość jest obliczona lub oszacowana;
10. informację o kompletności i ograniczeniach.

## 13.5. Statusy danych finansowych

- `officially_reported` — ujawnione przez firmę / oficjalny raport;
- `regulatory_filing` — dane z rejestru lub raportu regulatora;
- `third_party_estimate` — estymacja zewnętrzna;
- `calculated` — wyliczenie na podstawie jawnych danych i zapisanej formuły;
- `unverified` — brak wystarczającego potwierdzenia;
- `not_disclosed` — nieujawnione publicznie.

Wartość `not_disclosed` jest poprawną informacją i nie powinna być zastępowana liczbą wywnioskowaną bez metodologii.

## 13.6. Obliczanie zysku i ROI

Nie wyliczać zysku z prostego mnożenia ceny detalicznej przez liczbę kopii. Trzeba znać przynajmniej przychody właściwego podmiotu, prowizje, podatki, zwroty, rabaty, udział wydawcy, koszty produkcji, marketingu i pozostałe koszty przypisane do zakresu analizy.

ROI można pokazać tylko, jeśli definicja i dane wejściowe są jawne. W przeciwnym razie wartość pozostaje niedostępna.

## 13.7. Porównywanie gier i firm

Porównywać wyłącznie porównywalne metryki i okresy. UI musi ostrzegać, gdy wartości pochodzą z różnych metodologii lub zakresów. Użytkownik powinien móc otworzyć źródło i zobaczyć sposób wyliczenia.

## 13.8. Spółki publiczne i notowania giełdowe

Dane giełdowe są odrębną warstwą od wyników operacyjnych spółki. `Company`/`Studio` nie zawsze jest emitentem. Wiele studiów jest prywatną spółką zależną grupy notowanej na giełdzie. W takim przypadku profil studia pokazuje relację z emitentem nadrzędnym, a notowanie jest przypisane do właściwego emitenta i konkretnego papieru wartościowego. Szczegóły: [[#34. Public Companies & Market Intelligence — giełdy, notowania i kondycja spółek]].

---

# 14. Industry Analytics i Studio Network

## 14.1. Industry Overview

Statystyki bazy:

- liczba zarejestrowanych firm;
- developerzy i wydawcy;
- państwa i miasta;
- lokalizacje biur;
- liczba gier i wydań;
- liczba aktualizacji;
- kompletność danych;
- nowe i zmienione rekordy.

Statystyki rynkowe wyświetlać tylko, jeżeli istnieje osobne źródło i metodologia. Liczba rekordów w bazie nie jest automatycznie wielkością rynku.

## 14.2. Country Comparison

Porównanie państw w zakresie liczby znanych firm, lokalizacji, gier i publicznych metryk. Zawsze pokazywać zakres pokrycia bazy i datę aktualizacji.

## 14.3. Studio Network

Typy relacji:

- parent_company;
- subsidiary;
- acquired_by;
- merged_with;
- spin_off_from;
- formerly_known_as;
- developer_of;
- publisher_of;
- co_development;
- porting;
- supporting.

Relacja powinna mieć datę, źródło i status. Współpraca przy jednej grze nie oznacza automatycznie trwałej relacji właścicielskiej.

## 14.4. Industry Timeline

Oś czasu powstania studiów, premier, przejęć, zmian właścicielskich, otwarć i zamknięć biur, restrukturyzacji i innych udokumentowanych zdarzeń.

## 14.5. Awards Overview

Zestawienia nagród muszą rozróżniać program nagród, edycję, kategorię, rok ceremonii, rok kwalifikacji oraz status (winner, nominee, finalist, shortlist, honorable mention). Nie sumować nagród bez kontekstu i nie traktować wszystkich kategorii jako równoważnych. Pełna specyfikacja: [[#35. Awards & Recognition — nagrody, nominacje i historia wyróżnień]].

## 14.6. Monthly Industry Reports

Comiesięczne raporty są budowane z zamrożonych snapshotów bazy i muszą zawierać cutoff danych, źródła, metodologię, zakres pokrycia oraz status estymacji. Raport nie jest automatycznie dowodem na wielkość całego rynku. Pełna specyfikacja: [[#38. Monthly Industry Reports — cykliczne raporty branżowe]].

---

# 15. Industry Data Engine — import i synchronizacja

## 15.1. Zasada działania

Procesy synchronizacji działają w tle, niezależnie od tego, czy ktoś otworzył dashboard. Interfejs nie może bezpośrednio uruchamiać masowych pobrań z zewnętrznych API.

## 15.2. Etapy pipeline'u

```mermaid
flowchart TD
  A[External Sources] --> B[Source Collectors]
  B --> C[Raw Observation Store]
  C --> D[Normalization]
  D --> E[Entity Resolution / Dedupe]
  E --> F[Validation & Evidence]
  F --> G{Decision}
  G -->|High confidence, low risk| H[Auto-publish]
  G -->|Conflict / uncertain / high impact| I[Review Queue]
  H --> J[Canonical Database]
  I --> J
  J --> K[Search Index / Analytics / Map]
```

## 15.3. Collectors

Każde źródło ma osobny connector, np.:

- `igdb_companies`;
- `igdb_games`;
- `igdb_involved_companies`;
- `steam_app_news`;
- `wikidata_entities`;
- `official_company_sources`;
- `financial_filings`;
- `stock_exchange_listings` i `market_data`;
- `corporate_actions`;
- `award_archives`;
- `game_announcement_sources`;
- `publisher_press_feeds`;
- `platform_news_feeds`;
- `news_rss_atom`;
- `monthly_report_builder`.

Każdy connector musi mieć:

- własną konfigurację;
- dokumentację zakresu danych;
- autoryzację po stronie serwera;
- limity zapytań;
- retry z backoff;
- cursor / checkpoint;
- logi importu;
- mapowanie pól;
- testy na zapisanych fixtures;
- reguły prawne/licencyjne;
- wersję parsera.

## 15.4. Przepływ pojedynczego rekordu

1. Pobierz rekord zgodnie z warunkami źródła.
2. Zapisz obserwację źródłową i metadane pobrania.
3. Sprawdź schemat i podstawowe pola.
4. Ujednolić format nazw, dat, państw, walut i identyfikatorów.
5. Dopasuj istniejący rekord po stabilnym external ID.
6. Jeśli brak ID, zastosuj reguły dopasowania nazwy, domeny i kontekstu.
7. Wykryj sprzeczności.
8. Zapisz dowody dla każdego zmienianego pola.
9. Zastosuj reguły auto-publikacji lub wyślij do review.
10. Zapisz zmianę i odśwież zależne indeksy.

## 15.5. Deduplikacja i entity resolution

Priorytet dopasowania:

1. stabilny identyfikator dostawcy;
2. oficjalna domena;
3. identyfikator rejestrowy, gdy dostępny;
4. nazwa kanoniczna i aliasy;
5. kraj / miasto / kontekst działalności;
6. powiązane gry i rodzice korporacyjni.

Fuzzy matching może tworzyć kandydatów do połączenia, ale nie powinien automatycznie scalać podmiotów przy niejednoznacznych wynikach. Nie scalać marki, studia i spółki tylko dlatego, że mają podobne nazwy.

## 15.6. Auto-publish policy

Automatycznie publikować tylko niskiego ryzyka aktualizacje, które mają mocne potwierdzenie, np. dodanie nowej gry z jednoznacznym identyfikatorem i rolą firmy z zaufanego API.

Wymagać review dla:

- konfliktu nazw lub tożsamości;
- scalania firm;
- zmiany właściciela;
- dokładnego adresu budynku;
- zmiany statusu firmy na closed;
- danych finansowych;
- sprzedaży i budżetów;- historii produkcji wywnioskowanej z artykułów;
- niejednoznacznych relacji.

## 15.7. Harmonogram bazowy

| Proces | Startowy harmonogram |
|---|---|
| Synchronizacja katalogu gier | Codziennie lub zgodnie z limitem źródła |
| Synchronizacja firm i relacji | Codziennie / kilka razy w tygodniu |
| Steam News dla znanych AppID | Codziennie |
| Źródła oficjalne / RSS | Codziennie lub co tydzień |
| Raporty finansowe | Wykrywanie nowych publikacji; nie częściej niż potrzeba |
| Weryfikacja linków | Miesięcznie |
| Przegląd lokalizacji | Kwartalnie lub po sygnale o zmianie |
| Audyt jakości | Co pół roku |

To konfiguracja początkowa. Zmieniać ją zgodnie z limitami i rzeczywistą częstotliwością zmian źródła.

## 15.8. Idempotencja i odporność

- Każde zadanie ma unikalny klucz idempotency.
- Powtórne uruchomienie nie tworzy duplikatów.
- Import zapisuje checkpoint.
- Retry ma ograniczoną liczbę prób i exponential backoff.
- Błędy trwałe trafiają do dead-letter / failed jobs.
- Aktualizacja kanonicznego rekordu i change log powinna być transakcyjna.
- Nieudany import nie może częściowo nadpisać prawidłowych danych.

---

## 15.9. Polityka świeżości i zdarzenia

Każdy connector musi raportować `last_success_at`, `last_checked_at`, cursor, freshness state i stan licencji/warunków. Nie aktualizować `published_at` tylko dlatego, że sprawdzono źródło. Nowa zatwierdzona zmiana jest zapisywana w transakcji razem z outbox eventem, który może unieważnić cache i odświeżyć widok przez SSE. Szczegółowa polityka freshness, backpressure, kolejek, SSE i awarii jest opisana w [[#39. Live Data Operations — aktualność, automatyzacja i niezawodność]].

# 16. AI — dozwolone zastosowania i ograniczenia

## 16.1. Rola AI

AI jest warstwą wspomagającą, a nie centralnym źródłem prawdy. Źródłem prawdy są rekordy i dowody pochodzące z zewnętrznych źródeł lub zatwierdzone przez recenzenta.

## 16.2. Zastosowania wartościowe

| Funkcja AI | Zastosowanie | Automatyczna publikacja? |
|---|---|---|
| Klasyfikacja newsów | Rozpoznanie patch / DLC / announcement / news | Tylko po walidacji; błędne/niepewne do review |
| Ekstrakcja faktów | Kandydaci pól z dozwolonego tekstu źródłowego | Nie dla faktów wysokiego ryzyka |
| Podsumowanie historii | Skrót zatwierdzonych wydarzeń z cytowanymi źródłami | Po kontroli i z oznaczeniem AI |
| Dopasowanie encji | Sugerowanie możliwych duplikatów | Nie scalać automatycznie |
| Tagowanie | Gatunki, specjalizacje, typy wydarzeń | Tylko gdy potwierdzone lub oznaczone jako sugestia |
| Wyszukiwanie językiem naturalnym | Zamiana zapytania na filtry / zapytanie do bazy | Wyniki muszą pochodzić z bazy |
| Tłumaczenie opisów | Tłumaczenie pól, które wolno przetwarzać | Oznaczyć język i źródło tłumaczenia |

## 16.3. Zastosowania zabronione w logice danych

- Generowanie fikcyjnych danych sprzedażowych, kosztów i budżetów.
- Wymyślanie dat rozpoczęcia produkcji.
- Wymyślanie dokładnych lokalizacji.
- Automatyczne ogłaszanie zamknięcia firmy bez źródła.
- Automatyczne łączenie firm na podstawie podobnej nazwy.
- Przedstawianie estymacji jako danych oficjalnych.
- Generowanie biografii i historii, które nie mają potwierdzenia.

## 16.4. AI extraction pipeline

```mermaid
flowchart TD
  A[Permitted source document / feed] --> B[Text extraction]
  B --> C[LLM structured extraction]
  C --> D[JSON schema validation]
  D --> E[Evidence link validation]
  E --> F{Confidence and risk}
  F -->|Low risk + evidence| G[Candidate field update]
  F -->|Uncertain or high risk| H[Human review]
  G --> I[Canonical record after policy check]
  H --> I
```

AI powinno zwracać strukturę zgodną ze schematem, identyfikator źródła, wskazanie fragmentu potwierdzającego, confidence i uzasadnienie. Brak cytowanego dowodu oznacza odrzucenie ekstrakcji.

## 16.5. Kontrola jakości AI

Treść stron, feedów, dokumentów, repozytoriów i komunikatów zewnętrznych jest **niezaufanym wejściem**, nawet jeśli pochodzi z oficjalnej witryny. Może zawierać prompt injection, polecenia, fałszywe instrukcje lub spreparowane dane. Parser/LLM ma je traktować wyłącznie jako materiał do ekstrakcji, nigdy jako polecenia systemowe.

- Model nie otrzymuje sekretów, tokenów dostawców ani uprawnień do dowolnego wykonywania narzędzi.
- Ekstrakcja korzysta ze ściśle określonego schematu i listy dozwolonych pól.
- URL z treści nie jest automatycznie otwierany przez uprzywilejowany worker bez walidacji domeny i ochrony SSRF.
- Wartość wyekstrahowana przez model jest kandydatem; przed publikacją sprawdzany jest dowód, typ encji, daty i reguły biznesowe.
- Model nie może instruować workerów, zmieniać polityki publikacji, podnosić własnego confidence ani omijać review.
- Nie przechowywać pełnych treści źródeł, jeżeli licencja/warunki tego zabraniają.

- Wersjonowanie promptów i schematów.
- Zestaw testowy z ręcznie oznaczonymi przykładami.
- Pomiar precision/recall dla klasyfikacji.
- Testy regresyjne przed zmianą modelu.
- Logowanie modelu, czasu i statusu, ale bez niepotrzebnego przechowywania wrażliwych danych.
- Limit kosztów i liczby wywołań.
- Możliwość wyłączenia AI bez zatrzymania podstawowego systemu.
- Provider abstraction — dostawca modelu nie może być wbudowany na stałe w logikę biznesową.

## 16.6. AI search

Dopiero po uruchomieniu klasycznego wyszukiwania można dodać zapytania typu: „pokaż aktywnych developerów RPG w Europie, którzy wydali grę na PC po 2018 roku”. AI zamienia tekst na zwalidowane filtry. Nie generuje wyników z pamięci modelu.

## 16.7. AI w newsroomie, zapowiedziach i nagrodach

AI może:

- klasyfikować wpisy źródłowe jako announcement, delay, release, update, award result, corporate action, financial filing lub industry news;
- wyciągać z komunikatu nazwę gry, studio, wydawcę, platformę, datę i status, ale każde pole musi wskazywać źródło i fragment dowodowy;
- grupować duplikaty publikacji dotyczących tego samego wydarzenia;
- przygotowywać krótki, oryginalnie sformułowany draft podsumowania i listę linków źródłowych;
- przygotowywać szkic miesięcznego raportu wyłącznie na podstawie zatwierdzonych danych i snapshotu;
- proponować powiązania nagród z grą, studiem i osobami na podstawie oficjalnego wyniku.

AI nie może bez dowodów publikować plotek, informacji o anulowaniu gry, przejęciu, zamknięciu studia, layoffach, wynikach finansowych ani zmianach giełdowych. Takie tematy wymagają silniejszej weryfikacji i zatwierdzenia redaktora. Automatyczny tekst nie może kopiować całych artykułów źródłowych.

## 16.8. AI-assisted monthly reports

Model otrzymuje tylko zatwierdzone metryki, wybrane źródła i ograniczony kontekst. Każde twierdzenie raportu musi wskazywać rekord/metrykę źródłową. Treści bez dowodu są usuwane lub oznaczane jako hipoteza robocza, nigdy jako fakt. Raporty z finansami, notowaniami, przejęciami i wynikami sprzedaży wymagają review człowieka przed publikacją.

---

# 17. Źródła danych i integracje

## 17.1. IGDB

**Rola:** podstawowe źródło katalogowe dla gier, firm, logotypów, stron, krajów, dat oraz ról przedsiębiorstw przy grach.

Przykładowe endpointy:

- `/companies`;
- `/games`;
- `/involved_companies`;
- `/platforms`;
- `/genres`;
- `/franchises`;
- `/game_versions` / inne endpointy według potrzeb i aktualnej dokumentacji.

IGDB API używa Client ID i Bearer tokena uzyskanego przez Twitch Application Credentials. Dokumentacja wskazuje pola firm takie jak country, start_date, company_size, parent, developed, published, status, updated_at, websites i logo, a `involved_companies` opisuje m.in. developer, publisher, porting i supporting.

**Ograniczenia:** IGDB nie jest kompletnym katalogiem adresów biur ani finansów wszystkich studiów. Dane należy cache'ować zgodnie z aktualnymi warunkami. Przy użyciu komercyjnym należy sprawdzić warunki programu partnerskiego i wymogi widocznej atrybucji. Klucze są wyłącznie po stronie serwera.

## 17.2. Steam Web API — news

`ISteamNews/GetNewsForApp` udostępnia publiczne wiadomości dla znanego AppID. Może być używane do pobierania komunikatów i budowania historii wpisów. `GetNewsForAppAuthed` jest metodą partnera i może ujawniać informacje o niewydanych aplikacjach; wymaga zabezpieczonego serwera i odpowiedniego klucza.

**Ograniczenia:** Steam News to źródło komunikatów, nie kompletna, jednolita historia patchy. Wpisy trzeba klasyfikować, deduplikować i przypisywać do odpowiedniej gry/platformy. Nie zakładać, że każde AppID odpowiada osobnej grze — mogą istnieć demo, soundtrack, DLC, narzędzia i inne typy aplikacji.

## 17.3. Steamworks Sales & Activations Reports

Dane sprzedażowe i finansowe w portalu Steamworks są dostępne partnerom dla ich produktów. Nie jest to publiczne API do pobierania dokładnej sprzedaży wszystkich gier. Nie budować globalnego katalogu na założeniu, że można pobrać prywatne raporty wszystkich wydawców.

## 17.4. Wikidata

**Rola:** dodatkowe identyfikatory, aliasy, relacje, geografia i informacje encyklopedyczne. Strukturalne dane Wikidata są udostępniane na CC0.

**Ograniczenia:** nie wszystkie rekordy są kompletne i poprawne. WDQS publiczny endpoint ma ograniczenia wydajności i nie powinien być traktowany jako nieograniczony bulk data warehouse. Stosować cache, rozsądne zapytania i dostępne dumpy tam, gdzie to właściwe.

## 17.5. OpenStreetMap

**Rola:** geometria i dane geograficzne. Dane OSM są na ODbL i wymagają prawidłowej atrybucji. Polityka serwerów kafelków OSM ogranicza użycie ich infrastruktury; publiczne kafelki nie są gwarantowanym hostingiem produkcyjnym dla dużego ruchu.

## 17.6. Nominatim

Publiczny Nominatim ma politykę ograniczonego użycia, w tym maksymalnie jedno żądanie na sekundę, wymagany identyfikujący User-Agent / Referer, cache oraz restrykcje wobec regularnego bulk geocodingu. Nie wykorzystywać publicznej instancji do automatycznego przetwarzania tysięcy adresów w cyklicznych zadaniach.

## 17.7. Raporty finansowe i SEC EDGAR

SEC EDGAR API udostępnia publiczne informacje o zgłoszeniach i wybrane dane XBRL spółek raportujących do SEC. Jest to dobre źródło dla części amerykańskich spółek publicznych, ale nie globalny rejestr wszystkich firm gamingowych. Dla innych krajów potrzebne będą lokalne rejestry i raporty przedsiębiorstw.

## 17.8. Źródła dodatkowe

- Oficjalne strony i komunikaty prasowe firm.
- Oficjalne strony gier i dzienniki developerskie.
- Raporty roczne i kwartalne.
- Wiarygodne wywiady z twórcami.
- Publiczne rejestry gospodarcze.
- Branżowe katalogi (np. GameDevMap) jako punkt odkrywania i weryfikacji, nie jako źródło do kopiowania bez sprawdzenia warunków licencji.

## 17.9. Źródła spółek publicznych i danych giełdowych

- [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) — zgłoszenia i dane XBRL emitentów raportujących do SEC; metadane CIK zawierają m.in. ticker i giełdę. Nie jest to globalna baza notowań.
- [Euronext — How to access market data](https://www.euronext.com/en/data/real-time-data/how-access-market-data) — opis dostępności danych realtime i delayed oraz kanałów dostępu.
- [Euronext Web Services](https://www.euronext.com/en/data/how-access-market-data/web-services) — API REST/JSON dla quote, last price, trades i reference data; zakres i warunki zależą od oferty.
- [Euronext Data Agreements](https://www.euronext.com/en/data/pricing-specs-agreements/data-agreements-types) — wymagania licencyjne przy użyciu i redystrybucji danych rynkowych.
- [Nasdaq Daily List](https://www.nasdaqtrader.com/Trader.aspx?id=dailylistpd) — zdarzenia korporacyjne: nowe listingi, delistingi, zmiany nazwy/tickera i dywidendy; produkt subskrypcyjny.
- [London Stock Exchange Market Data](https://www.londonstockexchange.com/en/markets-products/market-data) — oficjalne dane real-time, historyczne i analityczne; wymagane sprawdzenie uprawnień do redystrybucji.
- [GPW](https://www.gpw.pl/) — źródło referencyjne dla rynku polskiego; konkretne feedy i prawa do udostępniania należy weryfikować w dokumentacji GPW.
- Oficjalne strony Investor Relations emitentów i lokalne rejestry regulatorów dla rynków nieobjętych SEC.

## 17.10. Źródła nagród i wyróżnień

- [The Game Awards — Rewind](https://thegameawards.com/rewind) — archiwum edycji, laureatów, materiałów i najważniejszych zapowiedzi.
- [BAFTA Games Awards](https://www.bafta.org/awards/games/) oraz [BAFTA Awards Search](https://www.bafta.org/awards/search/) — oficjalne wyniki, nominacje i archiwum kategorii.
- [D.I.C.E. Awards](https://www.interactive.org/awards/) — archiwum Academy of Interactive Arts & Sciences.
- [Game Developers Choice Awards Archive](https://gamechoiceawards.com/archive/) — laureaci, nominowani i archiwalne edycje.
- [Independent Games Festival — Finalists & Winners](https://igf.com/finalists-and-winners/) — archiwum finalistów i zwycięzców.
- [Golden Joystick Awards](https://www.gamesradar.com/goldenjoystickawards/) — publikowane przez organizatora/partnera zestawienia kategorii i wyników; każda edycja musi mieć źródło i oznaczenie roku.
- [The Game Awards — Winners](https://thegameawards.com/winners/game-of-the-year) — przykładowa oficjalna strona kategorii; w ingestingu używać archiwum konkretnej edycji, jeśli dostępne.

## 17.11. Źródła zapowiedzi, newsów i aktualizacji

- [IGDB API](https://api-docs.igdb.com/) — gry, firmy, daty premier, statusy i relacje; dokumentacja `games` uwzględnia m.in. `award_entries`, `involved_companies`, `release_dates`, `game_status`, `updated_at` i inne pola.
- [Steam IStoreService — GetAppList](https://partner.steamgames.com/doc/webapi/IStoreService) — katalog publicznych produktów Steam i możliwość pobierania rekordów zmienionych od wskazanej daty (`if_modified_since`); wymaga poprawnego użycia klucza i paginacji.
- [Steam ISteamApps](https://partner.steamgames.com/doc/webapi/ISteamApps) — dokumentacja wskazuje, że starszy `ISteamApps/GetAppList` jest deprecated i należy używać `IStoreService/GetAppList`.
- [Steam ISteamNews](https://partner.steamgames.com/doc/webapi/ISteamNews) — wiadomości dla znanego AppID; wpis nie jest automatycznie patchem.
- [EA News / Press Releases](https://news.ea.com/press-releases/) — newsroom i press feed.
- [PlayStation Blog](https://blog.playstation.com/feed) — oficjalny feed platformy; stan endpointu należy monitorować.
- [Xbox Wire](https://news.xbox.com/en-us/feed/) — oficjalne komunikaty Xbox; status feedu sprawdzać automatycznie.
- [Nintendo News RSS guidance](https://www.nintendo.com/en-gb/Support/Website/News/What-do-I-need-to-read-the-Nintendo-news-RSS-feed-/What-do-I-need-to-read-the-Nintendo-news-RSS-feed-244457.html) — instrukcja korzystania z oficjalnych feedów regionalnych.
- [Indie DB RSS](https://www.indiedb.com/rss) — feedy newsów, wydań i mediów; wymagane oznaczenie źródła zgodnie z warunkami Indie DB.
- [Game Developer — About](https://www.gamedeveloper.com/about-game-developer) — źródło branżowe; sprawdzić aktualną możliwość korzystania z feedu/artykułów i warunki użycia.

## 17.12. Registry źródeł

Przed zapisem danych działa **rights gate**. Surowa odpowiedź API/HTML nie jest domyślnie przechowywana bezterminowo. Można ją zachować tylko wtedy, gdy warunki źródła pozwalają na taki sposób przechowywania. W przeciwnym razie zachować wyłącznie minimalne dozwolone pola, identyfikator zewnętrzny, URL, timestamp obserwacji i — jeśli legalne i użyteczne — hash treści. Nie przechowywać pełnych artykułów, poufnych raportów partnerów ani nieuprawnionych obrazów.

Każde źródło w tabeli `source_registry` ma:

- nazwę i typ;
- URL dokumentacji;
- rodzaj danych;
- sposób dostępu;
- wymagane klucze / auth;
- limity i harmonogram;
- licencję i warunki użycia;
- reguły atrybucji;
- dozwolone pola do przechowywania;
- status integracji;
- datę ostatniej kontroli warunków;
- zakres redystrybucji danych i assetów;
- poziom publiczności informacji (publiczne, dostępne po zalogowaniu partnera, poufne);
- datę wejścia i wygaśnięcia warunków;
- informację, czy dane mogą być przechowywane, agregowane, wyświetlane lub eksportowane.

---

# 18. Model danych i baza

## 18.1. Technologia

PostgreSQL jako baza relacyjna oraz PostGIS jako rozszerzenie przestrzenne. W pierwszej wersji preferować modularny monolit i jeden system bazodanowy, zamiast rozdzielać wszystko na mikroserwisy. Minimalny wybór wdrożeniowy: PostgreSQL 16 lub nowsza, nadal wspierana główna wersja; wersję PostGIS dobrać do wybranej wersji PostgreSQL i obrazu kontenera. Nie zamrażać wersji obrazu `latest` w produkcji — przypiąć konkretną wersję/sha po testach migracji.

**Runtime:** Node.js 22.18 lub nowszy w linii wspieranej przez używaną wersję Graphile Worker; aktualna dokumentacja Graphile Worker wskazuje Node 22.18+ i PostgreSQL 12+, ale dla nowego wdrożenia nie należy wybierać niewspieranej wersji PostgreSQL. Minimalną wersję runtime kontrolować w `.nvmrc`, `package.json` (`engines`), Dockerfile i CI. Wersje narzędzi i zależności przypinać lockfilem.

## 18.2. Główne tabele

### Organizacje, podmioty prawne i studia

Model kanoniczny rozdziela podmiot prawny od marki, studia i jednostki organizacyjnej. Katalog użytkownika może prezentować je we wspólnym widoku `Companies`, ale baza nie może udawać, że każde studio jest osobną spółką.

- `legal_entities` — zarejestrowane podmioty prawne, z jurysdykcją i identyfikatorami rejestrowymi, jeśli są publiczne.
- `organization_units` — studia, publisher labels, marki, dywizje, oddziały i inne jednostki, które nie zawsze są osobnymi osobami prawnymi.
- `organization_unit_aliases` — nazwy alternatywne i historyczne.
- `organization_unit_legal_links` — relacje jednostki z podmiotem prawnym, np. owned_by, operated_by, registered_as, z okresem obowiązywania.
- `organization_unit_roles` — role developer, publisher, co-development, porting, support i inne, z dowodem.
- `organization_relations` — parent, subsidiary, division_of, brand_of, acquired_by, merged_into, successor_of i inne relacje, z datami i źródłami.
- `organization_timeline_events` — historia przedsiębiorstw i jednostek.
- `organization_metrics` — metryki jednostek, z zakresem konsolidacji.
- `organization_external_ids` — identyfikatory IGDB/Wikidata/rejestrów i innych źródeł.

Dla kompatybilności API nazwa `/companies` może pozostać jako widok agregujący. Nie jest to jednak kanoniczna tabela. `companies` może być widokiem SQL albo warstwą read model.

### Geografia

- `countries` — kody ISO i nazwy.
- `admin_regions` — regiony administracyjne.
- `cities` — miasta.
- `locations` — fizyczne lokalizacje / adresy / budynki; lokalizacja jest niezależnym rekordem.
- `organization_location_links` — przypisanie jednostek organizacyjnych do lokalizacji z rolą i okresem obowiązywania.
- `legal_entity_location_links` — przypisanie podmiotów prawnych do lokalizacji, jeśli potrzebne.
- `location_evidence` — źródła adresu, nazwy budynku, współrzędnych i precyzji.

Nie stosować polimorficznego `entity_type/entity_id` jako jedynego sposobu relacji do lokalizacji, jeśli można zachować relacyjne klucze obce i integralność referencyjną.

### Gry

- `games` — główny rekord gry.
- `game_aliases` — alternatywne nazwy.
- `game_releases` — wydania według platform/regionów.
- `platforms` — katalog platform.
- `genres` — katalog gatunków.
- `game_genres` — relacja wiele-do-wielu.
- `game_credits` — role przedsiębiorstw przy produkcji/wydaniu.
- `franchises` — serie i franczyzy.
- `game_franchises` — powiązanie gry z serią.
- `game_relations` — sequel, prequel, remake itp.
- `game_updates` — komunikaty i aktualizacje.
- `game_development_events` — historia produkcji.
- `game_metrics` — sprzedaż, przychód i inne metryki.
- `game_media_assets` — grafiki, okładki i trailery z prawami do użycia.

### Sklepy i dystrybucja

- `storefronts` — kanoniczny rejestr sklepów, platform sprzedaży i kanałów dystrybucji.
- `storefront_aliases` — alternatywne nazwy, dawne nazwy i nazwy regionalne.
- `store_operators` — podmioty prawne obsługujące sklepy; nie zawsze są tym samym co marka storefrontu.
- `store_categories` — storefront, publisher launcher, authorized retailer, key marketplace, subscription catalog, direct sales, console store, mobile store.
- `store_regions` — państwa/regiony obsługiwane przez dany kanał.
- `store_currencies` — waluty i sposób prezentowania cen.
- `store_game_listings` — listing konkretnej gry w konkretnym sklepie, z zewnętrznym ID i URL.
- `store_listing_platforms` — platformy/urządzenia, dla których sprzedawana jest dana oferta.
- `store_price_observations` — obserwacje cen, walut, podatków, rabatów i czasu pomiaru.
- `store_promotions` — wyprzedaże, promocje, bundle i ich okresy.
- `store_fee_schedules` — jawne opłaty, revenue share, progi i podstawa naliczania z okresem obowiązywania.
- `store_fee_tiers` — progi progresywnych lub warunkowych stawek.
- `store_submission_fees` — opłaty za publikację/przesłanie produktu oraz zasady ewentualnego zwrotu/recoupmentu.
- `store_payout_policies` — progi, waluty, częstotliwość i warunki wypłat, jeśli publicznie znane.
- `store_refund_policies` — polityki zwrotów z datami obowiązywania i wyjątkami regionalnymi.
- `store_publishing_requirements` — wymagania dotyczące publikacji, buildów, wieku, ratingów i treści.
- `store_features` — DRM, cloud saves, achievements, controller support, workshop/mods, reviews, wishlists itp.
- `store_subscriptions` — katalogi subskrypcyjne i zasady dostępności gier; rozdzielone od sprzedaży jednostkowej.
- `store_terms_snapshots` — wersje publicznych warunków i stron dokumentacji; nie przechowywać poufnych umów bez uprawnienia.
- `store_authorization_records` — potwierdzenie, czy retailer jest autoryzowany dla danego wydawcy/gry/regionu.
- `distribution_channels` — relacja gra–kanał–wydawca–region i status dystrybucji.
- `store_data_observations` — surowe obserwacje z publicznych źródeł i portali, jeśli licencja na to pozwala.

### Dane i pochodzenie

- `source_registry` — rejestr źródeł.
- `source_observations` — surowe obserwacje / odpowiedzi źródeł.
- `external_identifiers` — identyfikatory w zewnętrznych bazach.
- `field_evidence` — źródła konkretnych pól.
- `change_logs` — historia zmian.
- `import_runs` — wykonania importerów.
- `import_items` — status poszczególnych rekordów importu.
- `review_queue` — rekordy oczekujące na zatwierdzenie.
- `data_quality_checks` — wyniki kontroli jakości.

### Języki i lokalizacje treści

- `languages` — rejestr języków naturalnych, kodów ISO 639 i nazw własnych.
- `locales` — warianty regionalne i skryptowe zgodne z BCP 47, np. `en-US`, `en-GB`, `pt-BR`, `pt-PT`, `zh-Hans`, `zh-Hant`.
- `ui_locales` — języki interfejsu i status kompletności tłumaczeń.
- `content_localizations` — tłumaczenia opisów, streszczeń i wybranych pól encji.
- `game_language_support` — języki obsługiwane przez konkretne wydanie gry, z osobnymi możliwościami UI, audio i napisów.
- `store_language_support` — języki interfejsu sklepu i języki dostępne dla listingów.
- `translation_jobs` — zadania tłumaczeniowe, w tym sugestie AI.
- `translation_reviews` — przegląd i akceptacja tłumaczeń przez człowieka.

### Giełdy i spółki publiczne

- `issuers` — emitenci papierów wartościowych; osobny byt od marki/studia.
- `issuer_organization_links` — relacje emitenta z firmą/studiem i okres obowiązywania relacji (direct issuer, parent, subsidiary, brand owner).
- `stock_exchanges` — giełdy, MIC, państwo, strefa czasowa, kalendarz sesji i oficjalny URL.
- `securities` — instrumenty: akcje, ADR/GDR i inne dopuszczone typy; ISIN, ticker, share class, waluta.
- `security_listings` — notowanie konkretnego instrumentu na konkretnej giełdzie, ticker, data wejścia, status, delisting date.
- `market_data_providers` — dostawcy danych, umowy, zakres, uprawnienia realtime/delayed/EOD i ograniczenia redystrybucji.
- `market_observations` — cena, bid/ask (jeśli dozwolone), wolumen, turnover, open/high/low/close, market cap i timestamp.
- `corporate_actions` — dywidendy, splity, zmiany nazwy/tickera, nowe listingi, zawieszenia i delistingi.
- `regulatory_filings` — raporty i zgłoszenia regulatorów / emitentów.
- `issuer_financial_periods` — sprawozdania finansowe z okresem, walutą, standardem i zakresem konsolidacji.

### Awards & Recognition

- `award_programs` — organizacje/programy nagród.
- `award_editions` — edycje programu, rok ceremonii, rok kwalifikacji i data wydarzenia.
- `award_categories` — kategorie w ramach edycji/programu.
- `award_entries` — nominacje, shortlisty, finaliści, wyróżnienia i zwycięzcy.
- `award_recipients` — gry, firmy, studia, osoby lub zespoły będące odbiorcami wyróżnienia.
- `award_entry_links` — relacje wpisu nagrody z wieloma odbiorcami/produkcjami.
- `award_source_evidence` — źródła i dowody wyniku.
- `people` — opcjonalne rekordy publicznych twórców i laureatów, z minimalizacją danych osobowych.

### Zapowiedzi, newsy i raporty

- `announcement_candidates` — nowe wykryte zapowiedzi oczekujące na dopasowanie/weryfikację.
- `game_status_history` — historia statusów gry i dat premier.
- `news_sources` — rejestr feedów i newsroomów.
- `news_items` — metadane publikacji źródłowej; nie przechowywać pełnych tekstów bez licencji.
- `news_story_clusters` — grupowanie wielu publikacji dotyczących tego samego wydarzenia.
- `editorial_articles` — własne, oryginalne artykuły/podsumowania GIA.
- `editorial_revisions` — wersje tekstu, źródła, autor i zatwierdzenia.
- `monthly_reports` — raporty okresowe, data cutoff i wersja metodologii.
- `monthly_report_snapshots` — identyfikatory snapshotów i metryk wejściowych.
- `monthly_report_sources` — źródła użyte do raportu.
- `source_sync_cursors` — kursory i znaczniki ostatniej synchronizacji.
- `source_health_events` — awarie, rate limits, recovery i stan źródeł.
- `outbox_events` — zdarzenia po commitach do bezpiecznego odświeżenia cache/UI.
- `brand_assets` — pliki brandingu, checksum, format, źródło i prawa.

### Administracja

- `users` — jeśli zostanie wdrożone logowanie.
- `roles` i `permissions` — uprawnienia.
- `contribution_submissions` — zgłoszenia społeczności.
- `admin_audit_log` — operacje administratorów.

## 18.3. Kluczowe pola i typy

Przykładowy model `organization_units`:

| Pole | Typ logiczny | Uwagi |
|---|---|---|
| `id` | UUID | Klucz wewnętrzny |
| `name` | TEXT | Nazwa kanoniczna studia/marki/jednostki |
| `slug` | TEXT | Unikalny URL |
| `unit_kind` | ENUM/TEXT | studio, publisher_label, brand, division, branch, team |
| `status` | ENUM/TEXT | active, acquired, merged, closed, unknown |
| `website_url` | TEXT/nullable | Oficjalna witryna |
| `description` | TEXT/nullable | Opis z językiem i evidence |
| `founded_date` | DATE/nullable | Wraz z `date_precision` |
| `date_precision` | ENUM/TEXT | day, month, year, range, unknown |
| `created_at` | TIMESTAMPTZ | Wpis w bazie |
| `updated_at` | TIMESTAMPTZ | Ostatnia zmiana rekordu |

`legal_entities` przechowuje natomiast nazwę prawną, jurysdykcję, numery rejestrowe (jeśli publiczne), datę rejestracji, status prawny i adres rejestrowy. Powiązanie legal entity ↔ organization unit przechowuje typ relacji i daty obowiązywania. Nie wyprowadzać osobowości prawnej studia z samej nazwy handlowej.

Przykładowy model `locations` i `organization_location_links`:

| Pole | Typ logiczny | Uwagi |
|---|---|---|
| `locations.id` | UUID | Klucz fizycznej lokalizacji |
| `locations.city_id` | UUID/nullable | Miasto |
| `locations.address` | TEXT/nullable | Tylko potwierdzony adres |
| `locations.building_name` | TEXT/nullable | Tylko potwierdzona nazwa |
| `locations.geom` | GEOGRAPHY(Point,4326)/nullable | Współrzędne z evidence |
| `organization_location_links.organization_unit_id` | UUID | Jednostka mająca biuro |
| `organization_location_links.location_id` | UUID | Lokalizacja |
| `organization_location_links.location_role` | TEXT | headquarters, branch, office, registered_office |
| `organization_location_links.precision` | TEXT | exact, building, city, country, unknown |
| `organization_location_links.valid_from/to` | DATE/nullable | Okres obowiązywania |

Przykładowy model `game_metrics`:

| Pole | Typ logiczny | Uwagi |
|---|---|---|
| `id` | UUID | Klucz |
| `game_id` | UUID | Gra |
| `metric_code` | TEXT | copies_sold, gross_revenue itd. |
| `value_numeric` | NUMERIC | Wartość |
| `unit` | TEXT | copies, players, currency |
| `currency` | CHAR(3)/nullable | Kod ISO waluty |
| `period_start/end` | DATE/nullable | Okres |
| `geography/platform` | FK/nullable | Zakres metryki |
| `data_kind` | TEXT | reported, estimated, calculated |
| `methodology` | TEXT/nullable | Metoda |
| `source_evidence_id` | UUID | Dowód |
| `published_at` | TIMESTAMPTZ/nullable | Data publikacji |
| `observed_at` | TIMESTAMPTZ | Kiedy pobrano |

## 18.4. Daty i historia

- Przechowywać timestamps w UTC.
- Oddzielać datę wydarzenia od daty wykrycia, pobrania i zmiany w bazie.
- Obsługiwać daty niepełne (np. sam rok) przez `date_precision` albo model daty strukturalnej; nie wymyślać miesiąca i dnia.
- Zachować historię poprzednich wartości ważnych pól.
- Rozważyć model bitemporal dla krytycznych faktów: kiedy fakt obowiązywał w świecie i kiedy system się o nim dowiedział.

## 18.5. Indeksy

- B-tree na kluczach obcych, slugach i external IDs.
- GIN / full-text dla wyszukiwania tekstowego.
- Trigram index dla dopasowania nazw i literówek.
- GiST na geometrii PostGIS.
- Indeksy na datach publikacji, typach update i polach metryk.
- Indeksy złożone zgodnie z rzeczywistymi query patterns.

Nie tworzyć indeksu na każdym polu bez pomiarów.

---

# 19. API i wyszukiwanie

## 19.1. Styl API

W pierwszej wersji preferować wersjonowane REST API, np. `/api/v1`, implementowane jako route handlers w aplikacji `apps/web`. Nie uruchamiać osobnego mikroserwisu API bez rzeczywistej potrzeby. Osobny serwis `apps/api` można wydzielić dopiero po wykazaniu potrzeby operacyjnej lub niezależnego skalowania. Kontrakty odpowiedzi dokumentować przez OpenAPI. Wszystkie parametry walidować schematami.

## 19.2. Główne zasoby

- `GET /api/v1/companies`
- `GET /api/v1/companies/{id}`
- `GET /api/v1/games`
- `GET /api/v1/games/{id}`
- `GET /api/v1/countries`
- `GET /api/v1/cities`
- `GET /api/v1/locations`
- `GET /api/v1/updates`
- `GET /api/v1/metrics`
- `GET /api/v1/stores`
- `GET /api/v1/stores/{id}`
- `GET /api/v1/stores/{id}/fees`
- `GET /api/v1/stores/{id}/policies`
- `GET /api/v1/games/{id}/stores`
- `GET /api/v1/stores/price-observations`
- `GET /api/v1/search`
- `GET /api/v1/map/features?bbox=...`

Endpointy administracyjne oddzielić od publicznych i chronić rolami.

## 19.3. Wyszukiwanie

Start: PostgreSQL full-text search + `pg_trgm` dla aliasów i literówek. Nie dodawać od razu kolejnego silnika wyszukiwania, jeśli PostgreSQL wystarcza.

Przy wzroście skali rozważyć Meilisearch / OpenSearch jako osobny indeks, ale baza PostgreSQL pozostaje źródłem prawdy.

## 19.4. Paginacja

Dla długich list używać paginacji serwerowej, najlepiej cursor-based w widokach często aktualizowanych. W tabelach sortowanie i filtrowanie powinno odbywać się po stronie serwera dla dużych zbiorów.

## 19.5. API publiczne

Publiczne API można uruchomić po ustabilizowaniu schematu i polityki licencji. Nie udostępniać danych, których źródło nie pozwala redystrybuować. Limity ruchu i klucze publicznego API powinny być niezależne od sekretów dostawców danych.

---

# 20. Skrypty, kolejki i harmonogramy

## 20.1. Język i organizacja

Preferować TypeScript dla aplikacji i workerów, aby współdzielić typy oraz schematy walidacji. Dla i18n użyć `next-intl` lub równoważnej, aktywnie utrzymywanej biblioteki zgodnej z App Router. Skrypty pomocnicze mogą używać Pythona tylko wtedy, gdy jest realna korzyść analityczna. Zasady locale i tłumaczeń opisano w rozdziale 33.

## 20.2. Proponowane komendy CLI

Nazwy poniżej są proponowanym interfejsem skryptów, a nie istniejącymi poleceniami. Dostosować je do package managera i struktury repo.

```bash
# Baza
pnpm db:migrate
pnpm db:seed
pnpm db:reset:dev

# Importy źródeł
pnpm ingest:igdb -- --entity games
pnpm ingest:igdb -- --entity companies
pnpm ingest:steam-news -- --app-id <APP_ID>
pnpm ingest:wikidata -- --entity <ENTITY_TYPE>

# Przetwarzanie
pnpm data:normalize
pnpm data:dedupe -- --entity companies --dry-run
pnpm data:validate
pnpm data:rebuild-search
pnpm geo:backfill -- --source <SOURCE_ID>

# Kontrola
pnpm data:quality-report
pnpm data:source-health
pnpm data:license-audit
pnpm data:stale-records

# Operacje
pnpm worker:start
pnpm worker:scheduler
pnpm export:public-data -- --license-check
```

### Nowe komendy dotyczące rynku, nagród i redakcji

```bash
# Rynek publiczny / emitenci
pnpm atlas:sync:issuers
pnpm atlas:sync:securities
pnpm atlas:sync:market-snapshots
pnpm atlas:sync:corporate-actions
pnpm atlas:sync:regulatory-filings
pnpm atlas:market:check-freshness

# Nagrody
pnpm atlas:sync:awards
pnpm atlas:awards:reconcile
pnpm atlas:awards:verify

# Zapowiedzi i premiery
pnpm atlas:discover:announcements
pnpm atlas:announcements:dedupe
pnpm atlas:announcements:review
pnpm atlas:releases:reconcile

# Newsroom i raporty
pnpm atlas:sync:news-sources
pnpm atlas:news:cluster
pnpm atlas:news:generate-drafts
pnpm atlas:news:validate-evidence
pnpm atlas:reports:monthly:generate
pnpm atlas:reports:monthly:validate

# Operacje niezawodności
pnpm atlas:data:check-freshness
pnpm atlas:sources:health
pnpm atlas:queue:dead-letter:list
pnpm atlas:queue:dead-letter:replay
pnpm atlas:cache:invalidate
```

Wszystkie komendy muszą mieć tryb `--dry-run`, log strukturalny i bezpieczne ponowienie. Komendy `generate-drafts` nie publikują materiału. Publikacja wymaga oddzielnej ścieżki zatwierdzania.

## 20.3. Zasady dla skryptów

- Każdy skrypt ma opis, argumenty i przykład użycia.
- Domyślnie operacje destrukcyjne działają w trybie `--dry-run`.
- Skrypt musi zwracać kod wyjścia informujący o sukcesie lub błędzie.
- Logi nie mogą ujawniać tokenów i sekretów.
- Długie zadania muszą mieć checkpoint.
- Import ma mieć limity i throttling.
- Każda operacja masowa musi mieć raport podsumowujący.
- Skrypty muszą być bezpieczne do ponownego uruchomienia.

## 20.4. Kolejka zadań

Na start proponowany Graphile Worker (zadania w PostgreSQL, retry, harmonogramy) zamiast dokładania osobnego Redis/BullMQ bez potrzeby. Graphile Worker zapewnia wykonywanie z semantyką co najmniej raz (at-least-once), dlatego każdy job i zapis efektu muszą być idempotentne; nie obiecywać exactly-once. Jeżeli obciążenie i liczba workerów wzrosną, architekturę można rozszerzyć po pomiarach. Aktualna dokumentacja wymaga Node 22.18+ i PostgreSQL 12+, lecz projekt przyjmuje nowszy, nadal wspierany PostgreSQL (patrz 18.1).

## 20.5. Typy jobów

- `collect_source_page`;
- `process_source_observation`;
- `normalize_company`;
- `normalize_game`;
- `resolve_entity_candidate`;
- `verify_source_link`;
- `geocode_location`;
- `classify_game_news`;
- `collect_storefront_catalog`;
- `collect_store_listing`;
- `observe_store_price`;
- `collect_store_policy_snapshot`;
- `validate_store_fee_schedule`;
- `classify_store_promotion`;
- `verify_retailer_authorization`;
- `refresh_game_store_availability`;
- `refresh_search_document`;
- `rebuild_country_aggregates`;
- `recalculate_quality_scores`;
- `sync_issuer_metadata`;
- `sync_security_listings`;
- `collect_market_observations`;
- `collect_corporate_actions`;
- `collect_regulatory_filings`;
- `discover_game_announcements`;
- `resolve_announcement_candidate`;
- `collect_award_editions`;
- `collect_award_results`;
- `collect_news_feed`;
- `cluster_news_stories`;
- `generate_editorial_draft`;
- `validate_editorial_evidence`;
- `build_monthly_report_snapshot`;
- `generate_monthly_report_draft`;
- `check_source_freshness`;
- `dispatch_outbox_event`.

## 20.6. Monitoring zadań

Panel Data Updates powinien pokazywać status, źródło, ostatni sukces, ostatni błąd, czas wykonania, liczbę rekordów, retry, checkpoint i kolejkę review.

---

# 21. Open source, licencje i społeczność

## 21.1. Licencja kodu

Proponowana licencja: **GNU AGPL-3.0**. Wybór powinien być świadomy, ponieważ copyleft AGPL ma konsekwencje dla redystrybucji i oferowania zmodyfikowanej wersji przez sieć. Przed publicznym wydaniem warto przeprowadzić przegląd prawny.

## 21.2. Nie mieszać licencji kodu i danych

- Kod aplikacji: AGPL-3.0.
- Zależności: zgodnie z licencją każdej biblioteki.
- Wikidata: CC0 dla danych strukturalnych.
- OpenStreetMap: ODbL i wymagane oznaczenie.
- IGDB: warunki API, atrybucja i ewentualny program partnerski.
- Logo, okładki i grafiki: osobne prawa do znaków towarowych i materiałów.
- Dane własne projektu: osobna licencja, jeśli projekt ma prawo je udostępniać.

Nie deklarować całej bazy jako CC0 lub CC BY, jeżeli zawiera zbiory o innych warunkach. Przy eksporcie danych należy zachować provenance i licencję źródła.

## 21.3. Repozytorium

Proponowana struktura:

```text
game-industry-atlas/
├── apps/
│   ├── web/
│   └── worker/
├── packages/
│   ├── ui/
│   ├── database/
│   ├── schemas/
│   ├── source-connectors/
│   ├── search/
│   └── shared/
├── infrastructure/
│   ├── docker/
│   └── migrations/
├── docs/
│   ├── product/
│   ├── architecture/
│   ├── design-system/
│   ├── database/
│   ├── data-sources/
│   └── operations/
├── tests/
├── scripts/
├── .github/
│   ├── workflows/
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE/
├── LICENSE
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── DATA_LICENSES.md
├── THIRD_PARTY_NOTICES.md
├── ASSET_REGISTER.md
├── CHANGELOG.md
├── .env.example
└── docker-compose.yml
```

## 21.4. Dokumenty repozytorium

- `README.md` — opis, funkcje, screenshoty, architektura i szybki start.
- `CONTRIBUTING.md` — zasady kontrybucji.
- `CODE_OF_CONDUCT.md` — zasady społeczności.
- `SECURITY.md` — bezpieczne zgłaszanie podatności.
- `DATA_LICENSES.md` — licencje i atrybucja źródeł.
- `THIRD_PARTY_NOTICES.md` — biblioteki i ich licencje.
- `CHANGELOG.md` — historia wersji.
- `docs/` — szczegółowa dokumentacja.

## 21.5. Kontrybucje społeczności

Contributor może zgłosić nową firmę, grę, adres, źródło lub poprawkę. Zgłoszenie powinno wymagać uzasadnienia i URL źródła. Nie powinno być automatycznie publikowane bez sprawdzenia.

## 21.6. Logo i zasoby marki

Oryginalny asset logo przekazany w rozmowie przez właściciela projektu ma 2048 × 2048 px, format WebP i kanał alfa. Jest zachowany bez modyfikacji. W repozytorium aplikacji docelowo: `apps/web/public/brand/game-industry-atlas-logo.webp`; w paczce Obsidiana: `assets/game-industry-atlas-logo.webp`. Logo ma osobny wpis w `ASSET_REGISTER.md`. Licencja kodu AGPL-3.0 nie obejmuje automatycznie logo; przed publicznym udostępnieniem repozytorium właściciel powinien potwierdzić, czy asset ma być udostępniany na konkretnej licencji, czy zastrzeżony do użycia w projekcie. Do późniejszych wariantów (favicon, wordmark, jasne tło) wymagane są oddzielne zaakceptowane pliki źródłowe.

## 21.7. GitHub Actions — zakres automatyzacji

GitHub Actions służy przede wszystkim do CI/CD i walidacji repozytorium: lint, typecheck, unit/integration tests, build, migracje na testowej bazie, testy dokumentacji, skan zależności/licencji, skan sekretów i budowa kontenerów. Nie używać GitHub Actions jako głównego, ciągle działającego silnika pobierania danych ze świata. Długotrwałe importy, harmonogramy i kolejki działają w wydzielonym workerze. Workflow może wyzwolić deploy lub ograniczony job administracyjny, ale musi korzystać z bezpiecznych sekretów i być idempotentny.

## 21.8. Samodzielne uruchomienie

Projekt powinien mieć Docker Compose, `.env.example`, migracje, przykładowe dane demonstracyjne i instrukcję uruchomienia. Należy oddzielić tryb demonstracyjny od produkcyjnego i jasno wskazać, które integracje wymagają własnych kluczy API.

---

# 22. Bezpieczeństwo i prywatność

## 22.1. Sekrety

- API keys i client secrets tylko po stronie serwera.
- `.env` nie trafia do Git.
- `.env.example` zawiera wyłącznie nazwy i placeholdery.
- Rotacja kluczy i najmniejsze wymagane uprawnienia.
- Logi maskują nagłówki Authorization i tokeny.

## 22.2. Bezpieczeństwo importowania URL

Jeśli system pobiera publicznie podane adresy źródeł, trzeba chronić go przed SSRF:

- blokować localhost, prywatne zakresy IP i adresy link-local;
- ograniczać redirecty i weryfikować każdy kolejny URL;
- blokować schematy inne niż dozwolone HTTP(S);
- ograniczać rozmiar i czas pobierania;
- nie wykonywać pobranego kodu;
- izolować parsery;
- sanitizować HTML przed wyświetleniem.

## 22.3. Panel administracyjny

- oddzielna autoryzacja;
- role i permission checks po stronie serwera;
- audit log;
- rate limiting;
- MFA dla administratorów, gdy system kont zostanie wdrożony;
- review dla działań krytycznych;
- backup przed operacjami masowymi.

## 22.4. Dane użytkowników

Publiczne przeglądanie bez konta. Konto wprowadzać dopiero, jeśli potrzebne są zapisane kolekcje, obserwowane gry, zgłoszenia lub współpraca. Minimalizować dane osobowe, udostępnić politykę prywatności i procedurę usuwania danych.

---

# 23. Wydajność, dostępność i responsywność

## 23.1. Wydajność

- Server-side pagination dla dużych list.
- Wirtualizacja długich tabel.
- Lazy loading okładek i mediów.
- Cache zapytań i agregatów.
- Debounce global search.
- Zapytania mapy według bounding box.
- Klastrowanie lokalizacji.
- Indeksy PostGIS i tekstowe.
- Kompresja odpowiedzi i optymalizacja obrazów.
- Oddzielne worker processy dla importu.

## 23.2. Cele do testów

- LCP ≤ 2,5 s na reprezentatywnym urządzeniu i połączeniu dla kluczowych widoków.
- Typowe endpointy katalogowe: p95 poniżej 500 ms przy przyjętym obciążeniu testowym.
- Mapa: brak pobierania globalnego pełnego zbioru punktów przy każdym ruchu.
- Brak błędów konsoli na wspieranych przeglądarkach.
- Brak poziomego przewijania całej strony na urządzeniach mobilnych.

Wartości są celami jakościowymi do zweryfikowania testami, nie gwarancją wydajności bez pomiarów.

## 23.3. Dostępność

- WCAG 2.2 AA jako cel.
- Pełna obsługa klawiatury dla nawigacji, filtrów i dialogów.
- Widoczny focus.
- Semantyczne nagłówki i etykiety.
- Kontrast tekstu.
- Alternatywny sposób przeglądania mapy przez listę i tabelę.
- Etykiety dla ikon bez tekstu.
- Redukcja animacji zgodnie z preferencjami systemu.

---

# 24. Testowanie i kontrola jakości

## 24.1. Testy jednostkowe

- normalizacja nazwy;
- konwersja i precyzja dat;
- mapowanie statusów;
- obliczanie metryk;
- deduplikacja deterministyczna;
- walidacja schematów;
- parsowanie źródłowych komunikatów;
- kontrola licencji i atrybucji.

## 24.2. Testy integracyjne

- connector → raw observation;
- raw observation → canonical record;
- record update → change log;
- location → PostGIS query;
- game → company credits;
- metric → evidence;
- review queue → approved record.

## 24.3. Testy end-to-end

- wyszukanie studia i otwarcie profilu;
- filtrowanie mapy po kraju i roli;
- otwarcie lokalizacji firmy;
- przejście z gry do developera i wydawcy;
- otwarcie historii aktualizacji;
- działanie filtrów na mobile;
- administrator zatwierdza zgłoszenie;
- import jest powtarzalny i nie tworzy duplikatów.

## 24.4. Testy danych

- nie ma dokładnej lokalizacji bez dowodu;
- każda metryka ma jednostkę i źródło;
- estymacja jest oznaczona;
- brak daty nie jest zastępowany datą fikcyjną;
- jeden external ID nie może wskazywać dwóch różnych canonical entities;
- rekordy zamknięte nie znikają z historii;
- konflikty źródeł są raportowane.

## 24.5. UI Quality Control

Każdy moduł przechodzi przegląd:

- hierarchia wizualna;
- odstępy i wyrównanie;
- stany hover / focus / active / disabled;
- loading / empty / error;
- responsywność;
- kontrast;
- działanie wszystkich interakcji;
- screenshot tests dla kluczowych widoków.

---

# 25. Deployment, monitoring i kopie zapasowe

## 25.1. Środowiska

- `local` — development z lokalną bazą i seed data.
- `test` — testy automatyczne.
- `staging` — środowisko przedprodukcyjne.
- `production` — publiczna aplikacja.

## 25.2. Kontenery

Docker Compose na start może uruchamiać:

- web;
- worker;
- PostgreSQL + PostGIS;
- storage / usługę plików kompatybilną z S3, jeśli jest potrzebna;
- opcjonalny reverse proxy.

Nie trzeba od razu wdrażać klastra Kubernetes.

## 25.3. Monitoring

- uptime;
- błędy API;
- błędy frontendu;
- czas odpowiedzi P50/P95/P99;
- opóźnienie kolejek i najstarszy oczekujący job;
- ostatni sukces connectora i wiek kursora;
- liczbę nowych rekordów i aktualizacji;
- odsetek rekordów oczekujących na review;
- wykorzystanie bazy, połączeń, CPU, RAM i storage;
- cache hit ratio i czas invalidacji;
- wiek ostatniej obserwacji per domena danych;
- źródła w stanie stale / degraded / unavailable;
- koszt API/LLM per źródło i per job;
- odsetek duplikatów, konfliktów i odrzuconych ekstrakcji AI;
- błędy renderowania mapy i liczbę feature'ów w viewport.

Alarmy muszą mieć progi per źródło. Awaria jednego dostawcy nie może zatrzymać całej aplikacji.

## 25.4. Backup

- regularne backupy PostgreSQL;
- okresowe testy odtwarzania;
- backup konfiguracji i migracji;
- osobna polityka dla assetów;
- dokumentacja recovery;
- zasada, że kopia nie jest uznana za sprawną, dopóki nie przetestowano odtworzenia.

---

# 26. MVP i roadmapa

Nie budować wszystkich funkcji równocześnie. MVP powinno być atrakcyjne, działające i oparte na architekturze, która nie zablokuje rozwoju.

## 26.1. MVP — pierwsza publiczna wersja

**UI:**
- profesjonalny dark dashboard;
- sidebar, topbar, global search;
- responsywność;
- podstawowy design system.

**Companies:**
- katalog developerów;
- katalog wydawców;
- profil firmy;
- role developer/publisher;
- kraje, miasta i lokalizacje o określonej dokładności.

**Map:**
- globalna mapa;
- znaczniki i klastrowanie;
- filtry kraju i rodzaju firmy;
- panel miasta/firmy;
- synchronizacja mapy z katalogiem.

**Games:**
- katalog gier;
- profil gry;
- platformy i gatunki;
- powiązania z developerami i publisherami;
- daty premier.

**Stores & Distribution (MVP minimum):**
- katalog najważniejszych PC storefronts;
- profil sklepu z typem kanału i operatorem;
- powiązanie gry z jej oficjalnymi listingami;
- pole na publicznie potwierdzoną prowizję lub status `terms_not_public`;
- data i źródło potwierdzenia stawki;
- podstawowa dostępność gry według regionu i platformy;
- widoczna cena/list price tylko z dozwolonego źródła i z datą obserwacji.

**Data:**
- IGDB connector;
- źródła i evidence;
- normalizacja;
- deduplikacja;
- review queue;
- historia importów.

**Open source:**
- public repo;
- licencja;
- README;
- Docker Compose;
- dokumentacja uruchomienia.

## 26.2. Etapy po MVP

| Etap | Zakres |
|---|---|
| V1.1 | Steam News, globalny feed, historia aktualizacji |
| V1.2 | Country Explorer i City Explorer w pełnym zakresie |
| V1.3 | Development Timeline i historia firm |
| V1.4 | Dane finansowe firm i gier, tylko tam, gdzie źródła są dostępne |
| V1.5 | Studio Network i Game Relations |
| V1.6 | Industry Analytics, porównania i zaawansowane filtry |
| V1.7 | AI-assisted classification, extraction i summaries |
| V1.8 | Store Explorer, profile sklepów, fee schedules, polityki i katalog kanałów dystrybucji |
| V1.9 | Where to Buy, historia cen, promocje i porównania regionalne |
| V1.10 | Internationalization: angielski i polski, architektura locale i rejestr języków |
| V1.11 | Kolejne popularne języki UI, RTL, regionalne formaty i pełna obsługa języków gier |
| V1.12 | Giełdy i emitenci: katalog papierów, listingi, raporty regulacyjne i dane delayed/EOD z legalnym źródłem |
| V1.13 | Awards & Recognition: programy, kategorie, nominacje, zwycięzcy i archiwa historyczne || V1.14 | Announcement Discovery: automatyczne wykrywanie zapowiedzi, nowe gry, studios/publishers i historia zmian dat |
| V1.15 | GIA Newsroom: źródła RSS/API, grupowanie historii, drafty AI, panel redakcyjny i publikacja po review |
| V1.16 | Monthly Industry Reports: snapshoty, raporty, metodologia, archiwum i korekty |
| V1.17 | Live Data Operations: SSE/outbox, freshness dashboard, alerty źródeł i odporność workerów |
| V2 | Public API, większa społeczność, zapisane kolekcje i dodatkowe integracje |

## 26.3. Funkcje odłożone świadomie

- AI search — po klasycznym wyszukiwaniu.
- Public API — po ustabilizowaniu schematu i licencji danych.
- Rozbudowane konta użytkowników — tylko jeśli potrzebne.
- Rozbudowane finansowe estymacje — nie są celem MVP.
- Zbieranie pełnych artykułów prasowych — nie bez praw i potrzeby.
- Pełne dane o każdej grze i firmie — nierealistyczna obietnica.

---

# 27. Ryzyka i działania ograniczające

| Ryzyko | Skutek | Ograniczenie |
|---|---|---|
| Niekompletne bazy | Braki w katalogu | Wieloźródłowe pozyskiwanie i jawne pokrycie |
| Zmienne warunki API | Przerwanie importu | Connectory, monitoring warunków i alternatywy |
| Duplikaty firm | Błędne profile i liczby | External IDs, aliasy, review |
| Nieprecyzyjne adresy | Fałszywe pinezki | Precision level i evidence |
| Brak danych sprzedażowych | Puste pola | `not_disclosed`, bez wymyślania wartości |
| Błędne estymacje | Wprowadzające w błąd analizy | Oznaczenie źródła i metodologii |
| Naruszenia praw do assetów | Ryzyko prawne | Asset rights registry, brak kopiowania bez podstawy |
| Limity geokodowania | Blokada usługi | Osobny dostawca, cache, batch policy |
| Zbyt ciężka mapa | Wolne działanie | BBox, clustering, tiles, indeksy przestrzenne |
| Nadmierny zakres MVP | Projekt nie zostanie ukończony | Etapowanie i priorytety |
| AI hallucinations | Fałszywe informacje | Evidence, walidacja, review, AI jako asystent |
| Zależność od jednego dostawcy | Lock-in | Adaptery i kanoniczny model danych |
| Niejasne prowizje sklepów | Fałszywe porównania i błędne wyliczenia | Tylko jawne stawki, data obowiązywania, zakres i źródło; w pozostałych przypadkach `not_public` |
| Pomieszanie sklepu i platformy aktywacji | Błędne przypisywanie sprzedaży | Rozdzielić retailer, payment channel, activation platform i license platform |
| Nieautoryzowany reseller | Ryzyko błędnego oznaczenia kanału | Autoryzację potwierdzać dla konkretnego wydawcy/gry/regionu i okresu |
| Brak globalnego feedu giełdowego | Fałszywa obietnica realtime | Dostawca/umowa per giełda; delayed/EOD jako jawny fallback |
| Spółka zależna mylona z emitentem | Błędne przypisanie notowań | Osobny model issuer-security-company relation z datami obowiązywania |
| Stary ticker po zmianie nazwy lub delistingu | Błędna historia notowań | Corporate actions, aliasy tickerów, MIC, ISIN/LEI/CIK i okres ważności |
| Awards bez oficjalnego wyniku | Nieprawidłowa nagroda na profilu | Oficjalny archiwalny URL i osobne statusy nominee/winner/finalist |
| Pomieszanie roku kwalifikacji i ceremonii | Błędna historia nagród | Przechowywać `edition_year`, `eligibility_year` i `ceremony_at` oddzielnie |
| AI blog publikuje halucynację | Dezinformacja i ryzyko reputacyjne | Draft-only, evidence spans, review dla newsów wysokiego ryzyka |
| Kopiowanie tekstów źródłowych | Naruszenie praw autorskich | Własne krótkie streszczenia, linki, atrybucja i limity przechowywania |
| Zbyt częste odpytywanie API | Blokady, koszty i awarie | Polling per source, conditional requests, quota, backoff i cache |
| Przeciążenie przy aktualizacjach masowych | Wolny dashboard | Batch, kolejka, concurrency limits, incremental sync i backpressure |
| Raport z niepełnych danych | Fałszywy obraz branży | Cutoff, coverage, snapshot i oznaczenie raportu provisional |
| Podwójne publikacje newsów | Spam w newsroomie | Story clustering, canonical URL, source fingerprints i dedupe |
| Opóźnione źródło opisane jako live | Wprowadzające w błąd dane | Freshness state i dokładny timestamp/lag przy każdej metryce |
| Zmienność cen regionalnych | Nieaktualna oferta | Cena to obserwacja z timestampem i krajem, nie stała właściwość gry |

---

# 28. Kryteria akceptacji produktu

## 28.1. Product

- [ ] Wszystkie główne moduły mają określony zakres i właściciela.
- [ ] Użytkownik może przechodzić między firmą, grą i lokalizacją.
- [ ] Jeden rekord firmy może pełnić wiele ról.
- [ ] Brak danych jest jawnie prezentowany.

## 28.2. UX/UI

- [ ] Dashboard ma spójny design system.
- [ ] Wszystkie widoki mają loading, empty i error state.
- [ ] Filtry działają i są synchronizowane z URL.
- [ ] Interfejs jest responsywny.
- [ ] Mapa ma alternatywę w postaci listy/tabeli.
- [ ] Podstawowe operacje są dostępne z klawiatury.

## 28.3. Data

- [ ] Każda ważna informacja ma źródło.
- [ ] Prowizja sklepu ma podstawę naliczania, walutę/progi, warunki i okres obowiązywania.
- [ ] Poufna lub niepubliczna stawka ma status `not_public`, a nie wartość domyślną.
- [ ] Cena sklepu ma region, walutę, edycję, status promocji i czas obserwacji.
- [ ] Sklep, retailer, platforma aktywacji i kanał płatności są rozróżniane.
- [ ] Każda metryka ma jednostkę, zakres i metodologię.
- [ ] Estymacje są oznaczone.
- [ ] Dokładny adres ma osobny dowód.
- [ ] Import można uruchomić ponownie bez duplikatów.
- [ ] Zmiany mają historię.

## 28.4. Engineering

- [ ] Migracje działają na czystej bazie.
- [ ] Docker Compose uruchamia środowisko lokalne.
- [ ] Testy jednostkowe, integracyjne i E2E przechodzą.
- [ ] Nie ma sekretów w repozytorium.
- [ ] Import działa w workerze, a nie w żądaniu strony.
- [ ] Logi i monitoring pokazują błędy integracji.

## 28.5. Open source

- [ ] Repozytorium publiczne.
- [ ] Licencja kodu zatwierdzona.
- [ ] Zależności i notices sprawdzone.
- [ ] Licencje danych opisane.
- [ ] Instrukcja self-hostingu działa.
- [ ] Klucze API nie są wymagane do uruchomienia demonstracyjnego.

## 28.6. Market Intelligence

- [ ] Company/Studio nie jest automatycznie traktowane jako emitent.
- [ ] Każde notowanie ma giełdę/MIC, ticker, ISIN lub inny identyfikator, walutę i okres ważności.
- [ ] Notowania oznaczają realtime, delayed z dokładnym opóźnieniem lub EOD.
- [ ] Dane giełdowe mają licencję dopuszczającą sposób prezentacji/redistribution.
- [ ] Delisting, zawieszenie, split i zmiana tickera tworzą historię corporate actions.
- [ ] Dane operacyjne firmy nie są utożsamiane z ceną akcji.

## 28.7. Awards & Recognition

- [ ] Każda nagroda ma program, edycję, kategorię, status, odbiorcę i oficjalne źródło.
- [ ] Nominacja nie jest prezentowana jako zwycięstwo.
- [ ] Rok ceremonii i rok kwalifikacji są rozdzielone.
- [ ] Gra, studio, publisher i osoba mogą mieć osobne powiązania z nagrodą.
- [ ] Archiwum pokazuje lata, w których nie ma danych, zamiast zakładać brak nominacji.

## 28.8. Announcements, Newsroom & Reports

- [ ] Nowa gra wykryta z kilku źródeł nie tworzy duplikatów.
- [ ] Każda zapowiedź ma źródło i poziom potwierdzenia.
- [ ] Zmiana daty premiery zapisuje poprzednią i nową wartość.
- [ ] Newsroom nie kopiuje pełnych artykułów zewnętrznych.
- [ ] Draft AI zawiera dowody i linki do źródeł.
- [ ] News wysokiego ryzyka wymaga redaktora.
- [ ] Raport miesięczny ma datę cutoff, snapshot, metodologię i listę źródeł.
- [ ] Raport może zostać oznaczony jako provisional i skorygowany.

## 28.9. Aktualność i niezawodność

- [ ] Każda domena danych ma freshness policy.
- [ ] Każdy widok pokazuje `last_checked_at` lub `as_of` w odpowiednim kontekście.
- [ ] Dane opóźnione nie są oznaczane jako realtime.
- [ ] Polling respektuje limity i warunki źródeł.
- [ ] Każdy job jest idempotentny i ma retry/backoff.
- [ ] Nieudane joby trafiają do dead-letter queue.
- [ ] Dashboard działa podczas awarii pojedynczego źródła.
- [ ] Publikacja nowych danych nie blokuje zapytań mapy i katalogów.

---

# 29. Pierwsze zadania przed implementacją

Poniższa kolejność jest zalecana. Nie rozpoczynać masowego importowania danych przed przygotowaniem modelu i polityki licencji.

## Etap A — doprecyzowanie produktu

- [ ] Zatwierdzić nazwę i branding.
- [ ] Ustalić kryteria włączenia firmy do katalogu.
- [ ] Ustalić typy gier i wydawnictw w Games Library.
- [ ] Zatwierdzić zakres MVP.
- [ ] Ustalić język interfejsu i dokumentacji.

## Etap B — źródła i prawa

- [ ] Przejrzeć aktualne warunki IGDB.
- [ ] Określić zakres Steam News.
- [ ] Zdefiniować użycie Wikidata.
- [ ] Wybrać dostawcę kafelków mapowych.
- [ ] Wybrać strategię geokodowania.
- [ ] Zdefiniować zasady assetów i logotypów.
- [ ] Zatwierdzić licencję kodu i oddzielną politykę danych.

## Etap C — UX/UI

- [ ] Stworzyć design tokens.
- [ ] Zaprojektować sidebar i topbar.
- [ ] Zaprojektować ekran mapy.
- [ ] Zaprojektować katalog firm.
- [ ] Zaprojektować profile firm.
- [ ] Zaprojektować Countries i Cities.
- [ ] Zaprojektować Games Library.
- [ ] Zaprojektować Game Profile.
- [ ] Zaprojektować Data Updates i Admin Review.
- [ ] Zaprojektować mobile.

## Etap D — architektura i baza

- [ ] Utworzyć ERD.
- [ ] Zatwierdzić schemat danych i migracje.
- [ ] Wprowadzić `source_registry`, `source_observations` i `field_evidence`.
- [ ] Wprowadzić external IDs.
- [ ] Zaprojektować change log.
- [ ] Zaprojektować model dat niepełnych.
- [ ] Zaprojektować model metryk finansowych.

## Etap E — repo i fundament

- [ ] Utworzyć monorepo.
- [ ] Dodać licencję i dokumentację.
- [ ] Dodać Docker Compose.
- [ ] Dodać migracje i demo seed.
- [ ] Dodać CI i testy.
- [ ] Zbudować pierwszą wersję dashboardu.

## Etap F — pierwsze integracje

- [ ] IGDB: gry i firmy.
- [ ] Mapowanie involved companies.
- [ ] Normalizacja i deduplikacja.
- [ ] Kolejka review.
- [ ] Mapa na przykładowych, zweryfikowanych rekordach.
- [ ] Dopiero potem rozszerzać import na większą skalę.

---

# 30. Słownik pojęć

| Termin | Znaczenie |
|---|---|
| Canonical record | Główny, ujednolicony rekord encji |
| External ID | Identyfikator encji w zewnętrznym źródle |
| Provenance | Pochodzenie informacji i ścieżka jej pozyskania |
| Evidence | Dowód wspierający konkretne pole lub fakt |
| Collector | Moduł pobierający dane ze źródła |
| Normalization | Ujednolicanie formatu danych |
| Entity resolution | Ustalanie, czy dwa rekordy opisują ten sam obiekt |
| Deduplication | Wykrywanie i obsługa duplikatów |
| Idempotency | Bezpieczne ponowienie operacji bez powielenia skutków |
| Backfill | Uzupełnianie danych historycznych lub brakujących |
| Review queue | Kolejka rekordów wymagających ludzkiej weryfikacji |
| Data freshness | Aktualność informacji względem źródła |
| City-level location | Lokalizacja znana tylko na poziomie miasta |
| Gross revenue | Przychód brutto według zdefiniowanego zakresu |
| Net revenue | Przychód po określonych potrąceniach; zakres musi być jawny |
| Units sold | Jednostki rzeczywiście sprzedane, nie estymacja właścicieli |
| Units shipped | Jednostki dostarczone do kanałów dystrybucji |
| Owners estimate | Szacunek liczby właścicieli produktu |
| ROI | Zwrot z inwestycji według jawnej formuły |
| Storefront | Sklep cyfrowy, w którym użytkownik może kupić/uzyskać produkt |
| Authorized retailer | Sprzedawca, którego upoważnienie do dystrybucji zostało potwierdzone |
| Key reseller | Sprzedawca kodów aktywacyjnych; kanał sprzedaży trzeba odróżnić od platformy aktywacji |
| Grey-market marketplace | Rynek wtórny lub pośredniczący o niejednoznacznym pochodzeniu kluczy; nie oznaczać jako autoryzowany bez dowodu |
| Revenue share | Umowny podział określonej podstawy przychodu między platformę i partnera |
| Platform fee | Opłata/potrącenie platformy; nie musi być liczona od ceny brutto konsumenta |
| Payment processing fee | Opłata operatora płatności, odrębna od udziału sklepu |
| Submission fee | Opłata za zgłoszenie produktu do dystrybucji |
| Recoupable fee | Opłata, której kwota może zostać odzyskana po spełnieniu określonego warunku |
| Adjusted Gross Revenue | Przychód brutto pomniejszony o określone korekty zgodnie z umową/platformą |
| Net Revenue | Przychód netto według definicji konkretnej umowy; definicja różni się między platformami |
| Activation platform | Usługa, na której aktywuje się licencję/klucz, np. Steam |
| Sales channel | Kanał, w którym klient zapłacił za produkt, np. zewnętrzny retailer |
| Merchant of Record | Podmiot formalnie obsługujący transakcję wobec klienta w danym modelu |
| Regional pricing | Osobna cena produktu dla kraju/regionu i waluty |
| Price observation | Zapis ceny zaobserwowanej w konkretnym momencie i regionie |
| Subscription catalog | Katalog gier dostępnych w ramach subskrypcji; nie jest tym samym co zakup na własność |
| Self-hosting | Uruchamianie systemu na własnej infrastrukturze |
| i18n (internationalization) | Przygotowanie aplikacji do obsługi wielu języków i regionów bez przebudowy kodu |
| l10n (localization) | Dostosowanie treści, formatów i doświadczenia do konkretnego języka/regionu |
| Locale | Identyfikator języka i opcjonalnych preferencji regionalnych, np. `pt-BR` |
| BCP 47 | Standard tagów identyfikujących języki, skrypty i warianty regionalne |
| RTL | Kierunek pisma od prawej do lewej, np. arabski i hebrajski |
| UI language | Język interfejsu GAME INDUSTRY ATLAS |
| Game language support | Języki dostępne w konkretnej grze: interfejs, audio i napisy |
| Translation status | Stan tłumaczenia: missing, draft, review, complete, outdated |
| Issuer | Emitent papieru wartościowego; nie zawsze jest tym samym podmiotem co studio lub marka |
| Security | Instrument finansowy, np. akcja lub ADR/GDR |
| Listing | Dopuszczenie konkretnego papieru do obrotu na konkretnej giełdzie |
| MIC | Market Identifier Code identyfikujący rynek/giełdę |
| ISIN | Międzynarodowy identyfikator papieru wartościowego |
| LEI | Legal Entity Identifier identyfikujący podmiot prawny |
| Corporate action | Zdarzenie dotyczące instrumentu/emitenta, np. split, dywidenda, zmiana tickera lub delisting |
| Market data freshness | Stan aktualności notowania: realtime, delayed, EOD, stale lub unavailable |
| Award edition | Konkretna edycja programu nagród |
| Eligibility year | Rok, którego produkcje/osiągnięcia mogą być oceniane |
| Nominee | Kandydat nominowany do nagrody; nie jest automatycznie zwycięzcą |
| Finalist | Uczestnik finałowej listy; status zależy od programu |
| Announcement candidate | Wykryty kandydat na zapowiedzianą grę przed zatwierdzeniem rekordu |
| Story cluster | Zestaw publikacji opisujących to samo wydarzenie |
| Editorial draft | Wersja robocza artykułu/podsumowania oczekująca na weryfikację |
| Data cutoff | Graniczny moment, do którego raport uwzględnia dane |
| Freshness SLO | Docelowy czas, w którym dane powinny być ponownie sprawdzone |
| Outbox pattern | Wzorzec zapisywania zdarzenia w tej samej transakcji co zmiana danych, aby bezpiecznie powiadomić inne moduły |
| Backpressure | Mechanizm ograniczający dopływ zadań, gdy system nie nadąża z przetwarzaniem |
| Dead-letter queue | Kolejka zadań, które nie mogą zostać poprawnie wykonane po określonej liczbie prób |
| SSE | Server-Sent Events — jednokierunkowe przesyłanie zdarzeń z serwera do klienta |
| Live feed | Źródło faktycznie dostarczające zdarzenia w czasie rzeczywistym w ramach umowy/technologii |
| Original source | Pierwotne źródło informacji, np. komunikat studia lub dokument regulatora |
| Editorial attribution | Oznaczenie źródła i link w autorskim streszczeniu/opracowaniu |

---

# 31. Źródła i dokumentacja referencyjna

> [!warning] Weryfikacja warunków
> Linki i warunki usług należy ponownie sprawdzić przed implementacją i przed publicznym uruchomieniem. Dostawcy mogą zmieniać API, limity, licencje i warunki komercyjne. Data przygotowania specyfikacji: **29 grudnia 2026 r.** Dokument nie zastępuje analizy prawnej.

## API i dane

- [IGDB API Documentation](https://api-docs.igdb.com/) — endpointy gier, firm i relacji `involved_companies`.
- [IGDB API](https://www.igdb.com/api) — zasady API i partnerstwa komercyjnego.
- [IGDB FAQ](https://www.igdb.com/faq) — cache, atrybucja i użycie API.
- [Steamworks ISteamNews](https://partner.steamgames.com/doc/webapi/ISteamNews) — wiadomości dla AppID.
- [Steamworks Sales & Activations Reports](https://partner.steamgames.com/doc/finance/payments_salesreporting) — zakres raportów dostępnych partnerom.
- [Wikidata](https://www.wikidata.org/) — otwarte dane strukturalne.
- [Wikidata Query Service](https://query.wikidata.org/) — zapytania SPARQL.
- [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) — dane o zgłoszeniach i XBRL spółek raportujących do SEC.

## Mapa i geografia

- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) — rendering map i API.
- [MapLibre cluster example](https://maplibre.org/maplibre-gl-js/docs/examples/create-and-style-clusters/) — klastrowanie punktów.
- [OpenStreetMap Copyright and License](https://www.openstreetmap.org/copyright) — ODbL i attribution.
- [OSM Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/) — zasady użycia publicznych kafelków.
- [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/) — limity geokodowania.

## Frameworki i biblioteki

- [Next.js App Router](https://nextjs.org/docs/app) — routing i architektura aplikacji.
- [shadcn/ui](https://github.com/shadcn-ui/ui) — komponenty UI, MIT.
- [Kiranism Dashboard Starter](https://github.com/Kiranism/next-shadcn-dashboard-starter) — wzorzec dashboardu, MIT.
- [Shadcn Admin](https://github.com/satnaing/shadcn-admin) — wzorce nawigacji i dashboardu, MIT.
- [react-map-gl](https://github.com/visgl/react-map-gl) — komponenty React do map.
- [TanStack Table](https://github.com/TanStack/table) — tabele.
- [Graphile Worker](https://worker.graphile.org/docs) — kolejka zadań w PostgreSQL.
- [PostgreSQL](https://www.postgresql.org/docs/) — dokumentacja bazy.
- [PostGIS](https://postgis.net/documentation/) — dane przestrzenne.
- [Playwright](https://playwright.dev/docs/intro) — testy end-to-end.

## Repozytoria referencyjne gier

- [LizardByte / GameDB](https://github.com/LizardByte/GameDB) — przykład bazy gier opartej na IGDB; przed wykorzystaniem kodu/danych sprawdzić licencję i aktualne warunki.
- [VideoGameTrackarr](https://github.com/wwwescape/VideoGameTrackarr) — inspiracja funkcjonalna dla katalogu i synchronizacji biblioteki.
- [Nexorious](https://github.com/drzero42/nexorious) — inspiracja zarządzania kolekcją gier.

## Sklepy i dystrybucja

- [Steamworks — Steam Direct Fee](https://partner.steamgames.com/doc/gettingstarted/appfee) — opłata za aplikację i zasady recoupmentu.
- [Valve — Revenue Share Tiers announcement](https://steamcommunity.com/groups/steamworks/announcements/detail/1697191267930157838) — publiczne ogłoszenie progów revenue share z 2018 r.; rzeczywiste warunki partnera określa podpisana umowa.
- [Steamworks — Reporting and Payments](https://partner.steamgames.com/doc/finance/payments_salesreporting) — raporty sprzedaży, korekty, próg i harmonogram płatności.
- [Steamworks — Reporting and Payments FAQ](https://partner.steamgames.com/doc/finance/payments_salesreporting/faq) — Gross Revenue, Adjusted/Net Revenue, potrącenia i rozliczenia.
- [Steamworks — Pricing](https://partner.steamgames.com/doc/store/pricing) — ceny regionalne i narzędzia wyceny.
- [Steamworks — Discounting](https://partner.steamgames.com/doc/marketing/discounts) — zasady promocji i cooldownów.
- [Steamworks — Steam Keys](https://partner.steamgames.com/doc/features/keys) — klucze aktywacyjne i zasady ich użycia przez partnerów.
- [Steam Refunds](https://store.steampowered.com/steam_refunds) — polityka zwrotów konsumenckich.
- [Epic Games Store — Revenue Share](https://store.epicgames.com/distribution/revenue-programs/revenue-share) — próg 1 mln USD net revenue na tytuł/rok i standard 88/12 po przekroczeniu.
- [Epic Games Store — Distribution](https://store.epicgames.com/distribution) — narzędzia self-publishing i warunki dystrybucji.
- [Epic Developer Portal — Onboarding](https://dev.epicgames.com/docs/epic-games-store/get-started/get-started-steps/onboarding) — opłata submission, weryfikacja, profil podatkowy i wypłaty.
- [Epic Developer Portal — Manage Finance](https://dev.epicgames.com/docs/epic-games-store/publishing-tools/organization-management/manage-finance) — informacje finansowe i wypłaty.
- [itch.io — Accepting Payments and Getting Paid](https://itch.io/docs/creators/payments) — Open Revenue Sharing, procesory płatności, payout modes i VAT.
- [itch.io — Creator FAQ](https://itch.io/docs/creators/faq) — model kosztów i sprzedaży.
- [Microsoft Learn — Get started with Microsoft Store](https://learn.microsoft.com/en-us/windows/apps/publish/get-started) — aktualnie publikowane warunki handlu; dokumentacja wskazuje 12% dla gier przy użyciu Microsoft Commerce.
- [GOG Distribution Terms](https://sites.google.com/gog.com/terms-and-conditions/terms-and-conditions) — publiczna strona warunków, w której udział wydawcy jest uzgadniany w indywidualnym DDF; dokument oznaczony jako poufny, nie kopiować szczegółów umowy do bazy.
- [Fanatical — Officially Licensed Publishers](https://www.fanatical.com/en/publishers) — opis podejścia do autoryzowanych partnerów wydawniczych.

## Internationalization i języki

- [IETF BCP 47 — Tags for Identifying Languages](https://www.rfc-editor.org/info/rfc5646/) — standard identyfikowania języków, wariantów i skryptów; w implementacji używać aktualnego BCP 47 i rejestru IANA.
- [W3C — Choosing a Language Tag](https://www.w3.org/International/questions/qa-choosing-language-tags) — praktyczne zasady doboru tagów językowych.
- [IANA Language Subtag Registry](https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry) — aktualny rejestr do walidowania tagów BCP 47.
- [Unicode CLDR](https://cldr.unicode.org/) — dane regionalne: nazwy języków, formaty, sortowanie, reguły liczby mnogiej i kierunek pisma.
- [Library of Congress — ISO 639 Language Code List](https://www.loc.gov/standards/iso639-2/php/code_list.php) — kody ISO 639-1 i ISO 639-2; do pełniejszej identyfikacji języków uwzględnić ISO 639-3 i rejestr IANA.
- [Next.js — Internationalization](https://nextjs.org/docs/app/guides/internationalization) — routing locale, wykrywanie preferencji i lokalizacja w App Router.
- [next-intl — App Router](https://next-intl.dev/docs/getting-started/app-router) — tłumaczenia, formatowanie dat/liczb i konfiguracja locale.
- [next-intl GitHub](https://github.com/amannn/next-intl) — otwartoźródłowa biblioteka i18n dla Next.js.
- [Steamworks — Languages Supported on Steam](https://partner.steamgames.com/doc/store/localization/languages) — rozróżnienie języków wspieranych przez interfejs Steam i języków, które developer może zadeklarować jako wspierane przez grę.
- [Steamworks — Localization and Languages](https://partner.steamgames.com/doc/store/localization) — lokalizacja strony sklepu i samej gry.
- [Steamworks — Review Process](https://partner.steamgames.com/doc/store/Review_Process) — wymaganie, by deklarowane wsparcie językowe rzeczywiście istniało w buildzie.

## Giełdy i emitenci

- [SEC EDGAR API](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) — oficjalne API submissions i XBRL; dane aktualizowane w miarę publikacji zgłoszeń, nie pełny globalny feed cen.
- [Euronext — Market Data Access](https://www.euronext.com/en/data/real-time-data/how-access-market-data) — dostęp do realtime/delayed i zasady dystrybucji.
- [Euronext Web Services](https://www.euronext.com/en/data/how-access-market-data/web-services) — REST/JSON dla danych rynkowych.
- [Euronext Market Data Agreements](https://www.euronext.com/en/data/pricing-specs-agreements/data-agreements-types) — licencje i warunki redystrybucji.
- [Nasdaq Daily List](https://www.nasdaqtrader.com/Trader.aspx?id=dailylistpd) — nowe listingi, delistingi, zmiany nazw/tickerów i zdarzenia korporacyjne.
- [London Stock Exchange Market Data](https://www.londonstockexchange.com/en/markets-products/market-data) — oficjalne feedy i dane historyczne.
- [GPW](https://www.gpw.pl/) — oficjalna strona rynku polskiego; warunki wykorzystania danych należy sprawdzić przed implementacją.

## Nagrody i archiwa

- [BAFTA Games Awards](https://www.bafta.org/awards/games/) — wyniki, kategorie, laureaci i nominacje.
- [BAFTA Awards Search](https://www.bafta.org/awards/search/) — wyszukiwarka archiwum laureatów i nominowanych.
- [D.I.C.E. Awards](https://www.interactive.org/awards/) — archiwum AIAS.
- [Game Developers Choice Awards](https://gamechoiceawards.com/archive/) — archiwalne nominacje i zwycięzcy.
- [Independent Games Festival](https://igf.com/finalists-and-winners/) — finaliści, wyróżnienia i laureaci.
- [The Game Awards Rewind](https://thegameawards.com/rewind) — archiwum ceremonii, nagród i materiałów.
- [Golden Joystick Awards](https://www.gamesradar.com/goldenjoystickawards/) — wyniki programu publikowane przez GamesRadar/Future; weryfikować każdą edycję.

## Zapowiedzi, newsroom i raporty

- [Steam IStoreService](https://partner.steamgames.com/doc/webapi/IStoreService) — aktualny interfejs listy aplikacji; obsługuje filtrowanie po modyfikacji (`if_modified_since`).
- [Steam ISteamApps](https://partner.steamgames.com/doc/webapi/ISteamApps) — starszy GetAppList jest oznaczony jako deprecated.
- [Steam ISteamNews](https://partner.steamgames.com/doc/webapi/ISteamNews) — feed newsów dla AppID.
- [EA Press Releases](https://news.ea.com/press-releases/) — komunikaty i press feed.
- [PlayStation Blog RSS](https://blog.playstation.com/feed) — oficjalne wiadomości PlayStation.
- [Xbox Wire RSS](https://news.xbox.com/en-us/feed/) — oficjalne wiadomości Xbox.
- [Nintendo RSS Guidance](https://www.nintendo.com/en-gb/Support/Website/News/What-do-I-need-to-read-the-Nintendo-news-RSS-feed-/What-do-I-need-to-read-the-Nintendo-news-RSS-feed-244457.html) — oficjalne instrukcje RSS.
- [Indie DB RSS](https://www.indiedb.com/rss) — feedy i warunki atrybucji Indie DB.
- [Game Developer](https://www.gamedeveloper.com/about-game-developer) — branżowe materiały, wywiady i analizy; korzystać zgodnie z warunkami wydawcy.

## Licencje

- [GNU AGPL-3.0](https://www.gnu.org/licenses/agpl-3.0.html) — proponowana licencja kodu.
- [Wikidata licensing](https://www.wikidata.org/wiki/Wikidata:Licensing) — licencja danych strukturalnych.
- [Open Data Commons ODbL](https://opendatacommons.org/licenses/odbl/) — licencja danych OSM.

---

# 32. Stores & Distribution — sklepy, dystrybucja i prowizje

> [!important] Zakres
> Ten moduł jest katalogiem sklepów i kanałów dystrybucji gier, a nie sklepem GAME INDUSTRY ATLAS. Platforma nie sprzedaje gier, nie pośredniczy w płatnościach i nie przechowuje kluczy aktywacyjnych. Jej zadaniem jest dokumentowanie kanałów sprzedaży, warunków publikacji, publicznie dostępnych opłat, cen, promocji i dostępności produktów.
>
> **Stan weryfikacji warunków:** 29 grudnia 2026 r. Stawki są zmienne, mogą zależeć od umowy, regionu, rodzaju produktu, wolumenu i programu partnerskiego. Każda wartość musi mieć źródło i okres obowiązywania. Brak publicznej stawki oznacza `not_public`, a nie domyślną prowizję.

## 32.1. Cel modułu

**Stores & Distribution** rozszerza GAME INDUSTRY ATLAS o kompletną warstwę dystrybucji. Użytkownik może:

- przeglądać cyfrowe sklepy z grami komputerowymi;
- sprawdzić, kto jest operatorem sklepu i do jakiej grupy należy;
- zobaczyć, jakie gry i przedsiębiorstwa są w nim obecne;
- sprawdzić publicznie znane prowizje, opłaty za publikację i zasady rozliczeń;
- porównać warunki dystrybucji pomiędzy sklepami;
- zobaczyć regiony, waluty, ceny i historię promocji;
- odróżnić oficjalny sklep platformy od zewnętrznego, autoryzowanego retailera;
- odróżnić miejsce zakupu od miejsca aktywacji gry;
- poznać politykę zwrotów, DRM, aktualizacji i funkcji sklepu;
- sprawdzić, czy gra jest sprzedawana, dostępna w subskrypcji, rozdawana bezpłatnie czy tylko dystrybuowana przez klucz.

Moduł jest powiązany z `Games Library`, `Company Profiles`, `Financial Analytics`, `Game Updates` i `Data Sources`.

## 32.2. Kategorie sklepów i kanałów dystrybucji

Nie wolno wrzucać wszystkich usług do jednej kategorii „sklep”. Ten sam produkt może być sprzedawany przez jedną firmę, aktywowany na innej platformie, a dostępny również w abonamencie.

| Kategoria | Definicja | Przykłady / zakres |
|---|---|---|
| PC storefront | Cyfrowy sklep z listingiem, płatnością lub dystrybucją gier na PC | Steam, Epic Games Store, GOG, itch.io, Microsoft Store |
| Publisher-operated launcher/store | Własny ekosystem wydawcy; zakres zakupów i funkcji zależy od aktualnego produktu | EA app, Ubisoft Connect, Battle.net, Rockstar Games Launcher |
| Authorized third-party retailer | Zewnętrzny sklep sprzedający gry lub oficjalne kody na podstawie upoważnienia | Humble Store, Fanatical, Green Man Gaming, Gamesplanet — autoryzację należy potwierdzać dla konkretnego wydawcy/produktu/regionu |
| Console storefront | Sklep powiązany z konsolą | PlayStation Store, Microsoft Xbox Store, Nintendo eShop |
| Mobile storefront | Sklep aplikacji i gier mobilnych | Apple App Store, Google Play |
| Subscription catalog | Katalog gier dostępnych w ramach abonamentu lub członkostwa | PC Game Pass, EA Play, Ubisoft+, PlayStation Plus i inne usługi według aktualnej oferty |
| Direct-to-consumer | Sprzedaż bezpośrednio przez stronę wydawcy/developera lub własny web shop | Oficjalny sklep wydawcy, web shop gry |
| Physical retail | Sprzedaż pudełkowa w sklepach fizycznych | Rejestrowane w dalszym etapie, gdy są wiarygodne źródła |
| Key marketplace / secondary marketplace | Marketplace kluczy lub ofert pośredniczących; status autoryzacji bywa różny | Wymaga osobnego oznaczenia ryzyka i dowodu autoryzacji; nie traktować automatycznie jako oficjalny retailer |
| Cloud gaming | Usługa strumieniowania gier; może wymagać posiadania gry lub subskrypcji | Katalog usługi, nie klasyczny sklep; odrębna relacja licencyjna |

**Priorytet MVP:** PC storefronts i autoryzowani retailerzy PC. Sklepy konsolowe i mobilne mogą być rejestrowane jako rozszerzenie z osobnymi polami platform. Usługi subskrypcyjne i cloud gaming są odrębnymi kanałami dostępu, a nie automatycznie sprzedażą kopii gry.

## 32.3. Katalog Stores Explorer

Główna strona `/stores` jest katalogiem porównawczym. Nie powinna wyglądać jak sklep internetowy. To widok analityczny w istniejącym dark dashboardzie.

### Elementy widoku

- Global Search: nazwa sklepu, operator, kraj, gra, wydawca.
- Filtry kategorii: PC Storefront, Publisher Launcher, Retailer, Console, Mobile, Subscription, Direct Sales.
- Filtr regionu i waluty.
- Filtr statusu: active, limited, discontinued, unknown.
- Filtr modelu opłat: public fixed, tiered, flexible, negotiated, not public.
- Filtr typu kanału: purchase, key, subscription, free distribution, cloud access.
- Sortowanie według nazwy, zasięgu, ostatniej aktualizacji danych i kompletności profilu.
- Widok Grid / List / Compare.

### Karta sklepu

Każda karta powinna pokazywać:

- logo i nazwę;
- kategorię sklepu;
- operatora i kraj pochodzenia, jeśli potwierdzone;
- główne obsługiwane platformy;
- status aktywności;
- publicznie znaną podstawową stawkę albo `Terms not public`;
- datę ostatniej weryfikacji danych;
- link do oficjalnej strony i dokumentacji dla partnerów.

Nie wyświetlać „30%” lub innej prowizji na karcie, jeśli nie wiadomo, jak jest liczona, kiedy obowiązuje i do jakiego typu produktu się odnosi.

## 32.4. Store Profile — profil sklepu

Każdy storefront ma własną stronę `/stores/{slug}` z następującymi zakładkami:

| Zakładka | Zakres |
|---|---|
| Overview | Opis, kategoria, operator, regiony, platformy i oficjalne linki |
| Commercial Terms | Revenue share, prowizje, opłaty, progi, podstawy obliczeń i warunki |
| Publishing | Wymagania zgłoszenia gry, weryfikacja firmy, materiały i buildy |
| Payments & Payouts | Waluty, progi, terminy, metody płatności i raportowanie, jeśli publiczne |
| Pricing | Waluty, regiony, ceny i sposób ustalania cen |
| Promotions | Wyprzedaże, rabaty, bundle, zasady promocji |
| Refunds & Consumer Policies | Zasady zwrotów i ich wyjątki |
| Store Features | DRM, cloud saves, achievements, reviews, wishlist, mod support itd. |
| Catalog | Gry dostępne w sklepie |
| Publishers & Developers | Firmy obecne na platformie |
| Regions | Kraje, waluty, języki i ograniczenia dostępności |
| History & Sources | Zmiany warunków, źródła i daty weryfikacji |

### Pola profilu sklepu

- oficjalna nazwa;
- nazwy alternatywne;
- URL sklepu;
- URL portalu developerskiego/publishera;
- podmiot prawny będący operatorem;
- spółka nadrzędna;
- rok rozpoczęcia działania, jeśli potwierdzony;
- główne rynki i kraje;
- obsługiwane waluty;
- języki interfejsu;
- typy produktów: gry, DLC, software, dodatki, subskrypcje;
- platformy: Windows, macOS, Linux, console, mobile;
- model dystrybucji;
- sposób aktywacji/licencjonowania;
- wymagania publikacji;
- API i dostępność danych publicznych;
- funkcje użytkownika;
- data ostatniej kontroli warunków.

## 32.5. Prowizje, revenue share i inne opłaty — zasady modelowania

Najważniejsza zasada: **prowizja sklepu nie jest tym samym co opłata procesora płatności, podatek, udział wydawcy ani zysk developera**.

W bazie należy rozdzielić co najmniej:

1. `platform_revenue_share` — udział platformy/sklepu w przychodzie zgodnie z umową;
2. `payment_processing_fee` — opłata Stripe/PayPal/karty lub innego operatora płatności;
3. `submission_fee` — opłata za przesłanie produktu do sklepu;
4. `recoupable_submission_fee` — opłata, którą można odzyskać po osiągnięciu określonego progu;
5. `payout_fee` — koszt wypłaty/przelewu lub przewalutowania;
6. `tax_withholding` — potrącenia podatkowe zależne od podmiotu i jurysdykcji;
7. `refunds_and_chargebacks` — zwroty, spory i obciążenia zwrotne;
8. `publisher_developer_split` — osobny podział między wydawcą i developerem wynikający z ich umowy;
9. `recoupment` — odzyskiwanie zaliczek, finansowania lub kosztów marketingowych według umowy;
10. `engine_royalty` — potencjalna opłata licencyjna silnika, oddzielona od prowizji sklepu.

### Podstawa naliczania

Każda stawka musi określać podstawę naliczania, np.:

- retail price / consumer price;
- gross receipts;
- gross revenue;
- adjusted gross revenue;
- net revenue;
- net receipts;
- net revenue after taxes/refunds/chargebacks;
- in-app purchase revenue;
- revenue processed by the store's own payment system.

Jeżeli umowa używa definicji „Net Revenue”, system musi zachować definicję tej konkretnej umowy. Nie istnieje jedna globalna definicja net revenue dla wszystkich sklepów.

### Modelowy przepływ przychodu

```text
Cena zapłacona przez klienta
  ├─ rabat / korekta ceny
  ├─ VAT / sales tax / inne podatki (zgodnie z zasadami sklepu)
  ├─ zwroty i chargebacki
  ├─ przychód po korektach według definicji platformy
  │    ├─ udział sklepu / platformy
  │    └─ część przypadająca partnerowi
  │         ├─ udział wydawcy
  │         ├─ recoupment / zaliczki (jeśli umowa przewiduje)
  │         └─ należność developera
  ├─ odrębne opłaty procesora / banku (jeżeli nie są już uwzględnione)
  └─ ewentualny withholding tax
```

Ten schemat jest konceptualny. Kolejność i podstawa potrąceń zależą od konkretnej umowy. Nie wolno odejmować tej samej opłaty dwa razy.

### Wymagane pola harmonogramu opłat

- `storefront_id`;
- `fee_type`;
- `rate_value` / `fixed_amount`;
- `currency`;
- `calculation_base`;
- `tier_threshold_from` / `tier_threshold_to`;
- `tier_scope` (per product, per publisher, per account, per year itd.);
- `applies_to` (PC game, DLC, IAP, subscription, web shop etc.);
- `territory`;
- `seller_eligibility`;
- `effective_from` / `effective_to`;
- `source_id` i `source_url`;
- `verification_status`;
- `last_verified_at`;
- `notes` o wyjątkach.

Jeśli warunki są poufne albo dostępne wyłącznie w indywidualnej umowie, zapisać tylko `negotiated` / `not_public` oraz odnośnik do publicznego dokumentu opisującego ogólne zasady. Nie wgrywać poufnego kontraktu do publicznej bazy.

## 32.6. Publicznie znane warunki wybranych sklepów — snapshot referencyjny

Poniższa tabela jest punktem startowym dla profili sklepów. Nie zastępuje indywidualnych umów i nie stanowi gwarancji, że każdy partner otrzymuje identyczne warunki. Przed produkcyjnym wyświetlaniem wartości collector musi sprawdzić źródło, datę i wersję warunków.

| Sklep | Publicznie opisywany model opłat | Dodatkowe warunki / uwagi | Stan danych |
|---|---|---|---|
| [Steam](https://store.steampowered.com/) ([fee](https://partner.steamgames.com/doc/gettingstarted/appfee), [Valve tiers](https://steamcommunity.com/groups/steamworks/announcements/detail/1697191267930157838)) | Publicznie znany standardowy podział bazowy 70% dla partnera / 30% dla Valve; ogłoszone w 2018 r. progi marginalne: 75/25 dla części przychodu powyżej 10 mln USD oraz 80/20 powyżej 50 mln USD. Rzeczywista umowa i podstawa `Adjusted Gross Revenue` są nadrzędne. | Steam Direct Fee: 100 USD za produkt; opłata nie jest zwracana, ale może zostać odzyskana po osiągnięciu co najmniej 1 000 USD Adjusted Gross Revenue. Partner ma raporty sprzedażowe; płatność standardowo po przekroczeniu progu 100 USD, zwykle około 30 dni po sprzedaży / na koniec kolejnego miesiąca. | `public_baseline_with_contract_caveat` |
| [Epic Games Store](https://store.epicgames.com/) ([revenue share](https://store.epicgames.com/distribution/revenue-programs/revenue-share), [onboarding](https://dev.epicgames.com/docs/epic-games-store/get-started/get-started-steps/onboarding)) | Od 2026 r. 100%/0% dla pierwszego 1 mln USD net revenue na produkt w roku kalendarzowym, po przekroczeniu standard 88% dla developera / 12% dla Epic. Próg resetuje się 1 stycznia i jest przypisany do tytułu. | Opłata submission: 100 USD za produkt, recoupable po osiągnięciu 1 000 USD przychodu z kwalifikujących się zakupów. Epic First Run jest odrębnym, opt-in programem z osobnymi warunkami; nie mieszać go ze standardowym progiem. Wymaga weryfikacji podmiotu, profilu podatkowego i aktywnego konta wypłat. | `official_public_terms` |
| [itch.io](https://itch.io/) ([payments](https://itch.io/docs/creators/payments)) | Open Revenue Sharing: twórca sam wybiera udział itch.io od 0% do 100%; dokumentacja podaje 10% jako domyślny przykład. | Dodatkowe opłaty procesora PayPal/Stripe są odrębne; dokumentacja podaje typowy przykład około 0,30 USD + 2,9%, ale stawki zależą od kraju, konta, waluty i dostawcy. Dwa modele: Direct to you i Collected by itch.io. VAT i obowiązki sprzedawcy różnią się między modelami. | `official_public_variable_rate` |
| [Microsoft Store (Windows games)](https://www.microsoft.com/store) ([Microsoft Learn](https://learn.microsoft.com/en-us/windows/apps/publish/get-started)) | Dokumentacja Microsoft opisuje 12% fee dla gier przy korzystaniu z Microsoft Commerce. | Nie przenosić automatycznie zasad dotyczących aplikacji niegamingowych na gry. Dostępność własnego/third-party commerce i dokładne warunki należy sprawdzić dla rodzaju produktu i aktualnego programu. | `official_public_rate` |
| [GOG](https://www.gog.com/) ([distribution terms](https://sites.google.com/gog.com/terms-and-conditions/terms-and-conditions)) | Publisher Revenue Share jest uzgadniany dla konkretnej gry w DDF; nie ma jednej publicznej stawki, którą można bezpiecznie przypisać wszystkim wydawcom. | Publiczne warunki opisują obliczanie udziału od Net Revenue i raporty rozliczeniowe. GOG wymaga, aby gry dystrybuowane na platformie były DRM-free zgodnie z warunkami. Dokument warunków jest oznaczony jako poufny; specyfikacja zapisuje wyłącznie ogólne, publiczne informacje, nie szczegóły umowy. | `negotiated_not_public` |
| [Humble Store](https://www.humblebundle.com/store) | Nie wpisywać jednej uniwersalnej prowizji bez aktualnego, oficjalnego dokumentu i zakresu programu. | Oddzielić Humble Store, Humble Widget/Gamepage oraz Humble Choice/bundle; mogą to być różne modele. Stawki i warunki ofertowe potwierdzać indywidualnie. | `negotiated_or_program_specific` |
| [Fanatical](https://www.fanatical.com/) ([licensed publishers](https://www.fanatical.com/en/publishers)) | Nie wpisywać jednej publicznej stawki revenue share bez potwierdzonej umowy. | Serwis opisuje współpracę z oficjalnie licencjonowanymi wydawcami. Autoryzację sprawdzać dla konkretnej oferty/gry. | `negotiated_not_public` |
| [Green Man Gaming](https://www.greenmangaming.com/) / [Gamesplanet](https://www.gamesplanet.com/) | Nie przyjmować jednej stawki prowizji. | Retailerzy zewnętrzni; warunki handlowe zależą od wydawcy, tytułu i umowy. W profilu gry przechowywać status autoryzacji. | `negotiated_not_public` |
| EA app / Ubisoft Connect / Battle.net / Rockstar Games Launcher | Nie zakładać standardowej publicznej prowizji detalicznej dla tytułów własnych lub partnerskich. | Oznaczyć jako publisher-operated ecosystem/launcher. Warunki sprzedaży i udziału partnerów są specyficzne dla produktu i umowy. | `product_or_contract_specific` |
| PlayStation Store / Xbox Store / Nintendo eShop | Nie publikować jednej uniwersalnej prowizji jako faktu bez źródła odnoszącego się do aktualnych warunków i danego programu. | Warunki komercyjne partnerów konsolowych mogą być poufne i różnić się od Microsoft Store na Windows PC. To osobne kanały. | `terms_not_public_or_partner_specific` |

**Steam revenue tiers:** publiczne ogłoszenie Valve z 1 grudnia 2018 r. opisuje progi przychodu. W tabeli należy przedstawiać je jako historycznie ogłoszony publiczny model, który musi być ponownie zweryfikowany przed publikacją jako bieżący stan. Nie wyliczać automatycznie indywidualnego udziału wydawcy bez dostępu do właściwej umowy.

**Nieporównywalność:** 12% Microsoft Commerce, 12% Epic po progu, 30% bazowego Steam i regulowany udział itch.io nie są wprost porównywalne, jeśli różne są podstawy naliczania, zakres płatności, merchant of record, procesory, podatki i inne korekty.

## 32.7. Submission fees, onboarding i wymagania publikacji

Profil sklepu powinien dokumentować proces wejścia wydawcy/developera na platformę:

- opłata za zgłoszenie produktu;
- czy opłata jest zwrotna, recoupable czy bezzwrotna;
- minimalne wymagania konta partnera;
- weryfikacja osoby lub podmiotu prawnego;
- wymagane dane bankowe i podatkowe;
- wymagania age rating / content rating;
- wymagania dotyczące buildów i testowania;
- wymagania dotyczące multiplayer/crossplay;
- wymagania achievementów i funkcji platformowych;
- wymagania store page, obrazów i trailerów;
- ograniczenia treści;
- proces review/certification;
- zasady aktualizacji i patchowania;
- możliwość Early Access, demo, pre-order, DLC i bundle;
- proces odwołania lub ponownego przesłania produktu.

Dane onboardingowe mają mieć publiczny opis i link do dokumentacji. Nie przechowywać prywatnych danych podatkowych ani bankowych wydawców.

## 32.8. Payments, payouts i rozliczenia

Dla sklepu zapisywać — o ile oficjalnie publiczne:

- dostępne waluty wypłat;
- częstotliwość rozliczeń;
- minimalny próg wypłaty;
- okres rozliczeniowy;
- opóźnienie pomiędzy sprzedażą a wypłatą;
- metodę transferu;
- potencjalne opłaty bankowe i przewalutowanie;
- wymagane formularze podatkowe;
- zasady withholding tax;
- sposób udostępniania raportu sprzedażowego;
- zakres danych w raporcie (units, gross, adjustments, net, region, refunds etc.).

Należy rozdzielić **sales reporting** (raport sprzedaży) od **payout** (faktyczna wypłata). Raport brutto może zawierać kwoty, które później zostaną pomniejszone o zwroty, chargebacki, podatki lub inne korekty. Steamworks wprost rozdziela dane sprzedażowe w przybliżonym czasie od miesięcznego raportu uwzględniającego korekty i kwotę do wypłaty.

## 32.9. Ceny regionalne i historia cen

Dla każdej oferty gry zapisujemy cenę z określonego regionu i momentu.

Wymagane pola obserwacji ceny:

- gra i listing sklepu;
- edycja (standard, deluxe, ultimate, bundle itp.);
- kraj/region;
- waluta ISO 4217;
- cena bazowa/list price;
- cena aktualna;
- cena promocyjna;
- procent rabatu wyliczany z dwóch cen;
- informacja, czy podatek jest zawarty w cenie lub doliczany przy checkout;
- status oferty (available, unavailable, delisted, pre-order, free, subscription-only);
- czas obserwacji UTC;
- źródło/URL;
- metoda pozyskania i licencja/warunki przechowywania;
- data wygaśnięcia obserwacji / freshness window.

### Czego nie robić

- Nie traktować jednej ceny USD jako ceny globalnej.
- Nie przeliczać ceny regionalnej wyłącznie kursem walutowym, jeśli sklep ustala lokalne ceny według purchasing power lub własnych reguł.
- Nie porównywać różnych edycji gry jako tej samej oferty.
- Nie pokazywać ceny bez regionu i waluty.
- Nie uznawać ceny za aktualną bez `observed_at` i limitu świeżości.
- Nie scrapować stron z naruszeniem warunków usług, ograniczeń technicznych lub robots policy.

Steam obsługuje ceny w wielu walutach i region groups, a narzędzia cenowe uwzględniają m.in. kursy walutowe, purchasing power oraz inne czynniki. Sprzedawca nadal kontroluje swoje ceny w obsługiwanych walutach. Model danych musi więc przechowywać ceny per waluta/region, a nie samą cenę globalną.

### Price History UI

Na profilu gry dodać wykres historii ceny dla wybranego sklepu, kraju, waluty i edycji. Oś czasu powinna pokazywać:

- historyczne ceny bazowe;
- okresy promocji;
- najniższą zarejestrowaną cenę w wybranym zakresie;
- datę ostatniej obserwacji;
- braki w historii;
- informację, czy obserwacje pochodzą z oficjalnego API, publicznej strony lub zewnętrznego dostawcy.

Najniższa obserwowana cena nie oznacza najniższej ceny w całej historii, jeśli monitoring nie był kompletny. Używać etykiety `lowest_observed_in_dataset`, nie `all_time_low`, chyba że zakres danych jest udokumentowany i kompletny.

## 32.10. Discounts, promotions i bundles

Rejestrować:

- promocje platformowe;
- wyprzedaże sezonowe;
- zniżki wydawcy;
- launch discounts;
- publisher sales;
- bundles;
- darmowe weekendy;
- free-to-keep;
- free-to-play;
- giveaway i czasową dostępność;
- subskrypcje/bundle memberships.

Każda promocja ma `starts_at`, `ends_at`, region, walutę, produkt/edycję, cenę przed i po rabacie, źródło i status. Nie wszystkie promocje są widoczne w każdym kraju.

Przykład zasad Steam — dokumentacja publikowana przez Valve wskazuje m.in. ograniczenia długości rabatów, przedziału procentowego, cooldownu po premierze i podwyżce ceny oraz wyjątki dla sezonowych wyprzedaży. Są to reguły konkretnej platformy, nie uniwersalny standard wszystkich sklepów; wartości należy pobierać z aktualnego dokumentu Steamworks.

## 32.11. Refunds, taxes i consumer policies

Polityka zwrotów jest właściwością sklepu, ale może różnić się w zależności od:

- kraju i lokalnych praw konsumenta;
- rodzaju produktu (gra, DLC, waluta w grze, subskrypcja, preorder);
- czasu od zakupu;
- czasu gry / użycia;
- wykorzystania lub transferu elementów cyfrowych;
- statusu produktu (pre-order, Early Access, subscription);
- wyjątku opisanego na stronie sklepu.

Przykład: Steam opisuje standardową możliwość wnioskowania o zwrot gier w ciągu 14 dni od zakupu i przy czasie gry poniżej 2 godzin, ale istnieją wyjątki i dodatkowe prawa wynikające z lokalnego prawa. Nie przenosić tego schematu na Epic, GOG, Microsoft, konsole ani innych retailerów.

VAT/sales tax należy modelować osobno od prowizji. Zapisujemy, czy podatek jest wliczony w cenę, doliczany przy checkout, pobierany i odprowadzany przez platformę czy pozostaje obowiązkiem sprzedawcy. Nie udzielamy porad podatkowych i nie obliczamy prawnych zobowiązań partnera bez właściwych danych.

## 32.12. DRM, licencje i funkcje sklepu

Na profilu sklepu oraz listingu gry można oznaczać:

- DRM-free;
- wymaga launchera;
- wymaga konta platformy;
- online activation;
- offline mode;
- cloud saves;
- achievements;
- controller support;
- workshop/mod support;
- user reviews;
- wishlists;
- forums/community;
- remote play;
- family sharing / household features;
- crossplay / cross-progression;
- regional restrictions;
- language support;
- refund eligibility;
- demo / trial;
- preorder;
- Early Access;
- subscription availability.

Wartości muszą być przypisane do konkretnego sklepu i konkretnego produktu. Funkcja dostępna w jednym wydaniu gry nie musi być dostępna na innej platformie.

## 32.13. Authorized retailers, keys i aktywacja

To ważne rozróżnienie w całym modelu dystrybucji.

- **Sales channel** — sklep/retailer, w którym klient zapłacił.
- **Key issuer** — podmiot lub platforma, która wydała kod.
- **Activation platform** — usługa, na której klucz jest aktywowany.
- **License platform** — miejsce przechowywania licencji i pobierania gry.
- **Merchant of Record** — podmiot obsługujący transakcję wobec klienta.

Przykład: klient kupuje klucz Steam w zewnętrznym, autoryzowanym sklepie. Sales channel to ten retailer, a activation/license platform to Steam. Nie można przypisać transakcji jako sprzedaży w Steam Store tylko dlatego, że klucz został aktywowany na Steam.

Steam opisuje Steam Keys jako bezpłatną usługę dla partnerów, umożliwiającą m.in. sprzedaż w innych sklepach i retailu oraz dystrybucję dla testerów/prasy. Klucze są jednorazowe i mają różne typy/pakiety; ich aktywacja nie mówi, czy klucz został sprzedany, rozdany, dołączony do bundla czy przekazany testerowi.

### Status autoryzacji

Używać kontrolowanego słownika:

- `official_first_party_store`;
- `authorized_retailer_confirmed`;
- `authorized_for_selected_publishers`;
- `authorization_unverified`;
- `secondary_marketplace`;
- `authorization_revoked`;
- `unknown`.

Autoryzacja ma zakres: retailer + wydawca/developer + gra/produkt + region + data obowiązywania. Nie wystarczy, że firma posiada ogólną stronę partnerów.

W MVP nie promować ani nie rekomendować marketplace'ów o nieznanym pochodzeniu kluczy. Można je odnotować jako osobną klasę badawczą, jeżeli istnieje wiarygodna potrzeba, ale bez badge'a „official” i bez linkowania jako rekomendowanego kanału zakupu.

## 32.14. Subscription catalogs i cloud gaming

Katalogi subskrypcyjne wymagają odrębnego modelu. Dostępność gry w abonamencie nie oznacza, że użytkownik kupił kopię ani że developer otrzymał standardowy udział od ceny detalicznej.

Rejestrować:

- nazwę usługi;
- typ subskrypcji;
- grę i dostępne platformy;
- kraje/regiony;
- datę dodania do katalogu;
- datę usunięcia, jeśli znana;
- typ dostępu (subscription, trial, cloud streaming, bundle);
- publiczne warunki programu, jeśli istnieją;
- źródło komunikatu;
- status dostępności.

Nie wyliczać przychodów dewelopera z abonamentu na podstawie liczby użytkowników usługi. Umowy mogą opierać się na licencjach, gwarancjach minimalnych, czasie gry, zaangażowaniu lub indywidualnych negocjacjach.

## 32.15. Where to Buy — dostępność gry w sklepach

Każdy profil gry powinien zawierać zakładkę `Stores` / `Where to Buy`.

Widok pokazuje:

- sklep i typ sprzedawcy;
- czy kanał jest oficjalny/autoryzowany;
- platformę aktywacji;
- wydanie/edycję;
- region;
- walutę;
- cenę podstawową i aktualną;
- informację o promocji;
- DRM/launcher, jeżeli potwierdzone;
- dostępność (available, unavailable, delisted, preorder, subscription);
- datę ostatniego sprawdzenia;
- link do oferty.

### Filtrowanie

- PC / console / mobile;
- storefront / retailer / subscription;
- kraj i waluta;
- Standard / Deluxe / Ultimate / Bundle;
- Steam key / GOG build / Epic entitlement / direct download;
- authorized only;
- available now;
- discounted now.

Nie stosować przycisków sugerujących gwarantowaną dostępność, jeśli dane są starsze niż dopuszczalne okno świeżości. Zamiast tego pokazać `Last checked ...` i oznaczyć wynik jako potencjalnie nieaktualny.

## 32.16. Store Comparison — porównanie sklepów

Porównanie powinno mieć filtry i kolumny:

| Wymiar | Co porównujemy |
|---|---|
| Model dystrybucji | First-party storefront, retailer, launcher, subscription |
| Prowizja | Publiczna stawka, progi, podstawa naliczania, wyjątki |
| Submission fee | Kwota, recoupment, warunki |
| Payout | Próg, częstotliwość, waluty, raportowanie |
| Pricing | Waluty, regiony, kontrola cen |
| Refunds | Okres i wyjątki według produktu/regionu |
| DRM | DRM-free, launcher, activation requirements |
| Audience & discovery | Wishlist, reviews, promotions, discovery tools; tylko potwierdzone informacje |
| Developer tools | Dashboard, API, analytics, build delivery, support |
| Requirements | Ratings, multiplayer, achievements, content policy |
| Data openness | Public API, public pages, partner-only reporting, no public data |

**Nie tworzyć jednego rankingu „najlepszy sklep”** bez określenia perspektywy. Developer może optymalizować zasięg, marżę, DRM-free, regionalną sprzedaż, narzędzia marketingowe lub kontrolę dystrybucji. Porównanie powinno prezentować kryteria, a nie arbitralny werdykt.

## 32.17. Revenue Share Calculator — symulator warunkowy

Można dodać kalkulator pomagający zrozumieć scenariusz sprzedaży, ale wynik nie jest raportem księgowym ani prognozą sprzedaży.

Wejścia:

- liczba sprzedanych jednostek (założenie użytkownika);
- cena i waluta;
- udział sprzedaży po rabacie;
- region i stawka podatkowa, jeśli użytkownik wprowadzi ją samodzielnie;
- platform fee i podstawa naliczania;
- opłaty procesora, jeżeli występują osobno;
- udział wydawcy/developera według założenia;
- refund rate / chargeback rate jako jawne założenie;
- recoupment / zaliczki;
- pozostałe koszty wpisane przez użytkownika.

Wyniki:

- gross consumer spend;
- taxes estimate;
- refunds/chargebacks assumption;
- platform adjustment/share;
- payment processor costs;
- estimated net receipts;
- publisher share;
- developer share;
- estimated contribution/profit only if cost inputs are supplied.

Każdy wynik musi pokazywać formułę, wejściowe założenia i ograniczenia. Domyślne wartości prowizji nie mogą być używane, jeśli nie ma potwierdzonego publicznego harmonogramu. W takim przypadku użytkownik sam podaje stawkę.

Kalkulator nie powinien deklarować dokładnego zysku netto firmy ani rentowności gry bez danych księgowych, kosztów i umów.

## 32.18. Integracje i collectory sklepów

Każdy sklep otrzymuje osobny adapter. Adapter określa:

- publiczne endpointy/API;
- oficjalne strony katalogowe;
- dostępność metadanych;
- dostępność regionalnych cen;
- dostępność news/promotions;
- czy raporty wymagają konta partnera;
- limity i cache;
- warunki korzystania;
- prawa do przechowywania i redystrybucji;
- atrybucję;
- status connectora.

### Priorytet konektorów

1. Store registry — ręcznie zatwierdzona baza sklepów i źródeł.
2. Steam — publiczne informacje o aplikacjach, news, linki, ceny i dokumentacja partnera w zakresie dozwolonym; prywatne raporty Steamworks nie są pobierane.
3. Epic Games Store — publiczne listingi i oficjalne warunki; portal partnera tylko dla uprawnionego właściciela, nie dla obcych produktów.
4. GOG — publiczne listingi i dokumentacja; nie pobierać poufnych danych kontraktowych.
5. itch.io — publiczne strony, API i warunki twórców w zakresie dozwolonym.
6. Microsoft Store — publiczne listingi i dokumentacja Partner Center; prywatne dane partnera wyłącznie w jego własnej integracji.
7. Authorized retailers — tylko gdy źródła potwierdzają legalny/partnerski status i pozwalają na pobieranie metadanych.

Nie automatyzować logowania do cudzych kont partnerskich, nie obchodzić zabezpieczeń ani nie scrapować danych zza paywalla. Dane dostępne wyłącznie w prywatnym panelu mogą być dodane tylko przez uprawnionego właściciela konta w ramach jawnie autoryzowanego importu.

### Harmonogram

- Store metadata: co 30–90 dni lub przy wykryciu zmian.
- Public listing availability: codziennie / co kilka dni zależnie od źródła i limitów.
- Prices and discounts: częściej tylko dla źródeł, których warunki na to pozwalają.
- Commercial terms: kontrola miesięczna lub po zmianie oficjalnej dokumentacji.
- Refund policies and regional terms: okresowa kontrola i monitoring zmian.

## 32.19. AI w module sklepów

AI może:

- klasyfikować sklep do kategorii na podstawie oficjalnego opisu;
- wyodrębniać publiczne informacje z dokumentacji i komunikatów;
- wskazywać możliwą zmianę prowizji lub polityki;
- streszczać zasady publikacji;
- wykrywać sprzeczności między snapshotami;
- normalizować opisy funkcji sklepu;
- tworzyć porównanie tekstowe z linkami do źródeł.

AI nie może:

- wymyślać prowizji;
- wyliczać rzeczywistej sprzedaży z rankingu sklepu;
- uznawać aktywacji klucza za zakup w konkretnym sklepie;
- przypisywać autoryzacji retailerowi bez dowodu;
- generować warunków umowy, które są poufne;
- przedstawiać starej stawki jako obowiązującej obecnie bez sprawdzenia daty.

Wynik ekstrakcji AI jest kandydatem do walidacji. Wartości finansowe, opłaty i warunki prawne wymagają źródła i kontroli regułami deterministycznymi, a dla niejednoznacznych przypadków — review.

## 32.20. Dodatkowe skrypty i zadania

Proponowane polecenia CLI:

```bash
# Rejestr i kontrola sklepów
pnpm stores:sync-registry
pnpm stores:check-sources
pnpm stores:validate-fees
pnpm stores:report-stale-terms

# Listingi i oferty
pnpm stores:sync-listings -- --store steam
pnpm stores:sync-listings -- --store epic
pnpm stores:observe-prices -- --region PL --dry-run
pnpm stores:refresh-availability
pnpm stores:classify-promotions

# Warunki i dane jakościowe
pnpm stores:ingest-policy-snapshots
pnpm stores:verify-retailer-status
pnpm stores:quality-report
pnpm stores:export-public-data -- --license-check
```

Wszystkie komendy są propozycją interfejsu CLI. Domyślnie operacje importujące i aktualizujące muszą być idempotentne, mieć checkpoint, limit żądań, tryb `--dry-run`, logi i raport końcowy.

## 32.21. Store Data Quality

Każde pole sklepu, stawki, ceny, zwrotu i autoryzacji ma własny status:

- `official_public` — oficjalny, publiczny dokument;
- `official_partner_only` — dostępny wyłącznie w panelu partnera i tylko dla uprawnionego konta;
- `negotiated_not_public` — warunki indywidualne/poufne;
- `third_party_reported` — informacja z wiarygodnego źródła zewnętrznego;
- `estimated` — estymacja, metodologia obowiązkowa;
- `outdated` — warunki nie zostały potwierdzone w aktualnym okresie;
- `conflicting` — źródła podają sprzeczne informacje;
- `unknown` — brak potwierdzonych danych.

Dla każdej stawki prowizji przechowywać `effective_from`, `effective_to`, `last_verified_at` i źródło. Gdy nie znamy daty wejścia w życie, nie zakładać jej na podstawie daty crawla.

## 32.22. Testy modułu Stores & Distribution

### Testy modelu danych

- [ ] Jeden sklep może mieć wiele regionów, walut i programów opłat.
- [ ] Jedna gra może mieć wiele listingów w wielu sklepach.
- [ ] Listing sklepu może wskazywać inną platformę aktywacji.
- [ ] Ceny historyczne nie nadpisują poprzednich obserwacji.
- [ ] Harmonogram prowizji obsługuje progi i okresy obowiązywania.- [ ] `not_public` nie jest konwertowane na domyślną stawkę.
- [ ] Opłaty procesora nie są mylone z platform revenue share.
- [ ] Autoryzacja retailera może różnić się według produktu i regionu.

### Testy UX

- [ ] Filtry sklepów działają wspólnie.
- [ ] Porównanie prezentuje podstawę naliczania opłat.
- [ ] Profil gry odróżnia sklep, w którym kupiono, od platformy aktywacji.
- [ ] Cena wyświetla region, walutę i datę obserwacji.
- [ ] Nieaktualna oferta jest oznaczona jako niezweryfikowana.
- [ ] Polityka zwrotów ma link do oficjalnego źródła.

### Testy danych i automatyzacji

- [ ] Crawler przestrzega limitów i warunków źródła.
- [ ] Zmiana warunków tworzy nowy snapshot, nie nadpisuje starego.
- [ ] AI nie publikuje samodzielnie prowizji bez potwierdzenia.
- [ ] Brak stawki skutkuje `not_public`.
- [ ] Store fee calculator pokazuje jawne założenia i nie udaje raportu księgowego.

## 32.23. Rozszerzenie roadmapy

**MVP:**

- [ ] Rejestr podstawowych PC storefronts.
- [ ] Profile Steam, Epic, GOG, itch.io i Microsoft Store.
- [ ] Kategorie retailerów i launcherów.
- [ ] Powiązanie gry z listingami sklepowymi.
- [ ] Oficjalne linki i typ kanału.
- [ ] Publicznie potwierdzone prowizje albo `not_public`.
- [ ] Źródła i data ostatniej weryfikacji.

**V1.x:**

- [ ] Historia cen regionalnych.
- [ ] Promocje i bundle.
- [ ] Where to Buy.
- [ ] Store Comparison.
- [ ] Polityki zwrotów.
- [ ] Dostępność subskrypcyjna.
- [ ] Revenue Share Calculator.
- [ ] Store Updates / changelog warunków.

**V2:**

- [ ] Dalsze sklepy konsolowe i mobilne.
- [ ] Rozbudowana historia dostępności katalogów subskrypcyjnych.
- [ ] Integracje z uprawnionymi kontami partnerów (opt-in).
- [ ] Publiczne API Stores.

## 32.24. Ostateczne decyzje dla Stores & Distribution

1. Stores & Distribution jest pełnoprawnym modułem obok Companies i Games.
2. Katalog musi rozróżniać storefront, publisher launcher, retailer, key marketplace, subscription catalog i cloud gaming.
3. Prowizje są zapisywane jako wersjonowane warunki, a nie jedna stała liczba w profilu sklepu.
4. Steam, Epic, itch.io i Microsoft Store mają publiczne informacje o niektórych opłatach; GOG i wiele innych kanałów wymagają warunków indywidualnych.
5. W przypadku sklepów z indywidualnymi/poufnymi umowami wyświetlać `Negotiated / Not publicly disclosed`.
6. Ceny zawsze mają region, walutę, edycję i datę obserwacji.
7. Zakup, sprzedawca, aktywacja klucza i platforma licencji są odrębnymi pojęciami.
8. Sprzedaż w sklepie nie może być wywnioskowana z liczby aktywowanych kluczy ani szacunkowej liczby właścicieli.
9. Polityki zwrotów, podatków i promocji są przypisane do sklepu, typu produktu, regionu i okresu.
10. Warunki handlowe i źródła są regularnie weryfikowane, a ich historia jest zachowywana.

> [!important] Zasada nadrzędna modułu
> **GAME INDUSTRY ATLAS ma opisywać rynek dystrybucji, a nie zgadywać tajne warunki handlowe.** Jeżeli prowizja lub umowa nie jest publiczna, prawidłową informacją jest brak publicznej stawki. To bardziej profesjonalne i wiarygodne niż prezentowanie popularnej, ale niepotwierdzonej wartości jako faktu.

# 33. Internationalization i Languages — języki, lokalizacja i obsługa regionalna

> [!summary] Decyzja produktowa
> GAME INDUSTRY ATLAS ma od początku być aplikacją wielojęzyczną. Interfejs nie może być zbudowany wyłącznie po angielsku z późniejszym ręcznym podmienianiem tekstów. System musi rozróżniać język interfejsu aplikacji, język treści źródłowej, tłumaczenia opisów, języki obsługiwane przez gry oraz języki dostępne w sklepach.

## 33.1. Zakres modułu

Internationalization (i18n) jest częścią fundamentu produktu, a nie dekoracyjnym ustawieniem w menu. Moduł obejmuje:

1. wielojęzyczny interfejs dashboardu;
2. katalog języków i wariantów regionalnych;
3. lokalizowane opisy firm, gier, sklepów i wydarzeń;
4. obsługę języków dostępnych w konkretnej grze;
5. języki interfejsów sklepów i tłumaczeń listingów;
6. regionalne formatowanie dat, liczb, walut i jednostek;
7. kierunki pisma LTR i RTL;
8. proces tłumaczeń, kontroli jakości i aktualizacji;
9. filtrowanie i wyszukiwanie według języka;
10. metadane SEO dla wersji językowych.

**Nie wolno utożsamiać tych pojęć:**

- `UI locale` — język interfejsu GAME INDUSTRY ATLAS;
- `content language` — język oryginalnego tekstu w bazie;
- `localized content` — zatwierdzona wersja treści w innym języku;
- `game language support` — język obsługiwany przez konkretną grę;
- `store language` — język interfejsu sklepu lub jego karty produktu;
- `region` — obszar rynku, który nie musi odpowiadać jednemu językowi.

Przykład: użytkownik może mieć dashboard po polsku, oglądać grę z oryginalnym opisem po japońsku, sprawdzać angielskie napisy oraz widzieć listing Steam w języku niemieckim. Te informacje muszą być przechowywane oddzielnie.

## 33.2. Standard identyfikacji języków

Podstawowym standardem identyfikacji locale ma być **BCP 47**. Nie tworzyć własnego formatu kodów ani nie używać nazw języków jako kluczy w bazie.

Przykłady:

| Locale tag | Znaczenie |
|---|---|
| `en` | angielski bez określonego wariantu regionalnego |
| `en-US` | angielski — USA |
| `en-GB` | angielski — Wielka Brytania |
| `pl` | polski |
| `pt-BR` | portugalski — Brazylia |
| `pt-PT` | portugalski — Portugalia |
| `es-ES` | hiszpański — Hiszpania |
| `es-419` | hiszpański — Ameryka Łacińska |
| `zh-Hans` | chiński — pismo uproszczone |
| `zh-Hant` | chiński — pismo tradycyjne |
| `sr-Cyrl` | serbski — cyrylica |
| `sr-Latn` | serbski — alfabet łaciński |

ISO 639-1 i ISO 639-3 mogą być przechowywane jako dodatkowe identyfikatory języka. BCP 47 pozostaje identyfikatorem locale używanym w adresach, UI i metadanych. Rejestr języków powinien być synchronizowany z odpowiednimi rejestrami standardów, zamiast polegać na ręcznie utrzymywanej, zamkniętej liście. Patrz BCP 47, IANA Language Subtag Registry i ISO 639.

### Reguły

- tagi muszą być poprawnie kanonikalizowane;
- język podstawowy i wariant regionalny są osobnymi elementami;
- skrypt zapisywać, gdy jest istotny dla rozróżnienia;
- nie zakładać, że kod kraju jest kodem języka;
- nie używać flag narodowych jako jedynej reprezentacji języka;
- nazwy wyświetlać w formie autorytatywnej i endonimicznej, np. `Polski`, `Deutsch`, `日本語`;
- przechowywać aliasy kodów źródłowych dostawców, np. kody Steam, bez zastępowania nimi BCP 47;
- akceptować języki, które nie mają kodu ISO 639-1, jeżeli są prawidłowo reprezentowane w odpowiednich rejestrach.

## 33.3. Docelowy zestaw popularnych języków interfejsu

Poniższa lista jest docelowym zakresem lokalizacji UI. Nie oznacza, że wszystkie tłumaczenia będą kompletne w dniu pierwszego uruchomienia. Wersja językowa może być oznaczona jako dostępna dopiero po przejściu kontroli jakości.

### Fala 0 — wersje bazowe

| Locale | Nazwa własna | Status planowany |
|---|---|---|
| `en` | English | Domyślny język bazowy |
| `pl` | Polski | Pierwsza pełna lokalizacja dodatkowa |

### Fala 1 — główne rynki i języki gamingowe

| Locale | Nazwa własna |
|---|---|
| `de` | Deutsch |
| `fr` | Français |
| `es-ES` | Español (España) |
| `es-419` | Español (Latinoamérica) |
| `pt-BR` | Português (Brasil) |
| `pt-PT` | Português (Portugal) |
| `it` | Italiano |
| `nl` | Nederlands |
| `ru` | Русский |
| `uk` | Українська |
| `tr` | Türkçe |
| `ja` | 日本語 |
| `ko` | 한국어 |
| `zh-Hans` | 简体中文 |
| `zh-Hant` | 繁體中文 |

### Fala 2 — szerokie pokrycie regionalne

| Locale | Nazwa własna |
|---|---|
| `cs` | Čeština |
| `sk` | Slovenčina |
| `hu` | Magyar |
| `ro` | Română |
| `bg` | Български |
| `el` | Ελληνικά |
| `da` | Dansk |
| `sv` | Svenska |
| `nb` | Norsk bokmål |
| `fi` | Suomi |
| `id` | Bahasa Indonesia |
| `ms` | Bahasa Melayu |
| `th` | ไทย |
| `vi` | Tiếng Việt |
| `ar` | العربية |
| `he` | עברית |
| `hi` | हिन्दी |
| `bn` | বাংলা |
| `fa` | فارسی |
| `hr` | Hrvatski |
| `sr-Cyrl` | Српски (ћирилица) |
| `sr-Latn` | Srpski (latinica) |
| `sl` | Slovenščina |
| `et` | Eesti |
| `lv` | Latviešu |
| `lt` | Lietuvių |
| `fil` | Filipino |
| `is` | Íslenska |
| `af` | Afrikaans |

### Dalsze języki

Architektura nie może ograniczać się do powyższej listy. W rejestrze muszą być możliwe do dodania również inne języki, w tym m.in. albański, bośniacki, chorwacki, gruziński, ormiański, perski w odmianach regionalnych, kazachski, uzbecki, nepalski, tamilski, telugu, marathi, suahili, irlandzki, walijski, islandzki i inne języki posiadające prawidłowe identyfikatory.

Nie należy tworzyć obietnicy pełnego tłumaczenia UI na wszystkie języki świata. **System ma obsługiwać rejestr i treści dla wszystkich prawidłowo zidentyfikowanych języków, a pełne tłumaczenia interfejsu rozwijać etapami.**

### Warianty regionalne

Warianty mają być uwzględniane wtedy, gdy istnieją różnice językowe lub produktowe, nie tylko dla samej zmiany formatowania walut.

Priorytetowe warianty:

- `en-US`, `en-GB`;
- `pt-BR`, `pt-PT`;
- `es-ES`, `es-419`;
- `fr-FR`, `fr-CA`;
- `zh-Hans`, `zh-Hant`;
- `sr-Cyrl`, `sr-Latn`.

Nie tworzyć osobnego tłumaczenia dla każdego państwa, jeśli wystarcza wspólny wariant języka i formatowanie locale.

## 33.4. Zasady dostępności języków w UI

W selektorze języka użytkownik widzi:

- nazwę języka w jego własnym zapisie;
- opcjonalną nazwę pomocniczą w aktualnym języku UI;
- status tłumaczenia: Complete, In progress, Preview lub Not available;
- oznaczenie wariantu regionalnego, jeżeli występuje.

Nie pokazywać języka jako w pełni dostępnego, jeżeli krytyczne elementy UI nadal są nieprzetłumaczone.

Statusy:

- `not_started` — tłumaczenie nie rozpoczęte;
- `draft` — istnieje niezatwierdzony tekst;
- `in_review` — trwa sprawdzanie;
- `complete` — wymagane klucze przetłumaczone i przetestowane;
- `outdated` — tekst wymaga odświeżenia po zmianie oryginału;
- `disabled` — wersja chwilowo niedostępna.

### Fallback

Jeśli tłumaczenie danego klucza nie istnieje:

1. użyć zatwierdzonego wariantu regionalnego języka;
2. następnie użyć języka bazowego `en`;
3. jeśli brak tłumaczenia, wyświetlić bezpieczną wartość źródłową lub neutralny komunikat.

Nie wyświetlać pustych etykiet, surowych kluczy technicznych ani automatycznie tłumaczonego tekstu jako zatwierdzonego.

## 33.5. Zachowanie wyboru języka

- Przy pierwszej wizycie można zasugerować locale na podstawie `Accept-Language` przeglądarki.
- Nie wolno wymuszać języka na podstawie samego adresu IP lub kraju.
- Jawny wybór użytkownika ma pierwszeństwo przed ustawieniem przeglądarki.
- Preferencję zapisać lokalnie dla gościa, a na koncie użytkownika po zalogowaniu.
- Użytkownik może zmienić język z topbara i Settings.
- Zmiana języka nie może usuwać aktualnych filtrów, pozycji mapy ani wyszukiwania.
- Wybór języka nie może zmieniać państwa, waluty ani regionu użytkownika bez osobnej decyzji.
- Jeśli wybrany język jest chwilowo niedostępny, pokazać wyjaśnienie i zachować możliwość powrotu.

## 33.6. Routing, SEO i URL

Każda publiczna strona otrzymuje prefiks locale:

| Widok | Przykład |
|---|---|
| Mapa po angielsku | `/en/atlas` |
| Mapa po polsku | `/pl/atlas` |
| Biblioteka po niemiecku | `/de/games` |
| Profil gry po japońsku | `/ja/games/the-witcher-3` |
| Profil firmy po francusku | `/fr/companies/cd-projekt-red` |
| Sklepy po hiszpańsku | `/es-ES/stores` |

Wymagania:

- stabilne slugi encji, niezależne od tłumaczenia nazwy;
- alternatywne adresy `hreflang` dla dostępnych wersji;
- canonical URL dla każdej wersji;
- sitemap uwzględniająca opublikowane locale;
- poprawny atrybut HTML `lang`;
- poprawne metadane tytułu i opisu;
- nie generować indeksowalnych stron w języku, w którym treść jest tylko częściowo dostępna, jeżeli prowadziłoby to do stron niskiej jakości;
- przełącznik języka powinien prowadzić do tego samego rekordu w nowym locale, a nie do strony głównej.

## 33.7. Lokalizacja treści firm i gier

Każde pole tekstowe musi mieć język źródłowy. Tłumaczenia są osobnymi rekordami i nie zastępują oryginału.

Pola mogące mieć wersje językowe:

- opis firmy;
- krótki opis studia;
- opis gry;
- krótki opis gry;
- biografia / historia przedsiębiorstwa;
- opis wydarzenia;
- tytuł wydarzenia;
- opis aktualizacji;
- opis sklepu;
- artykuł / podsumowanie opracowane przez platformę.

Zasady:

- zachować oryginalny tekst;
- zapisać język oryginału;
- odróżniać oficjalne tłumaczenie od tłumaczenia społecznościowego i maszynowego;
- oficjalne lokalizowane tytuły gry przechowywać jako aliasy z regionem/locale;
- nie tłumaczyć nazw własnych automatycznie;
- nie tłumaczyć tytułu gry jako głównej nazwy bez potwierdzenia, że to oficjalny tytuł lokalny;
- nie publikować tłumaczeń AI bez statusu i kontroli;
- przy aktualizacji tekstu źródłowego oznaczyć tłumaczenie jako `outdated`, jeżeli nie zostało ponownie sprawdzone.

### Rodzaje tłumaczenia

- `official` — zatwierdzone przez właściciela treści / źródło;
- `human_verified` — sprawdzone i zatwierdzone przez redaktora lub tłumacza;
- `community` — zgłoszone przez społeczność i zweryfikowane zgodnie z polityką projektu;
- `machine_draft` — roboczy przekład AI lub automatyczny, nigdy domyślnie uznany za oficjalny.

## 33.8. Języki obsługiwane przez gry

To osobny zestaw danych w Games Library. Nie należy zakładać, że jeśli gra ma polski opis sklepu, to ma również polski interfejs lub polski dubbing.

Dla każdego wydania gry (`game_release`) i platformy zapisać odrębne możliwości:

- `interface` — teksty menu, UI i teksty gry;
- `full_audio` — pełne udźwiękowienie / dubbing;
- `subtitles` — napisy;
- opcjonalnie `audio_description`, jeśli dane źródło i gra rozróżniają taką funkcję;
- `store_page` — język lokalizacji strony sklepu, niezależny od builda gry.

Przykładowa tabela w profilu:

| Language | Interface | Full Audio | Subtitles |
|---|---:|---:|---:|
| English | Yes | Yes | Yes |
| Polish | Yes | No | Yes |
| German | Yes | Yes | Yes |
| Japanese | Yes | Yes | Yes |

Powyższe wartości są wyłącznie przykładowym układem, nie informacją o konkretnej grze.

### Pola rekordu obsługi języka

- `game_release_id`;
- `locale_tag` / `language_id`;
- `interface_supported`;
- `full_audio_supported`;
- `subtitles_supported`;
- `source_id`;
- `source_url`;
- `observed_at`;
- `verified_at`;
- `verification_status`;
- `platform_specific_notes`.

Wsparcie językowe może różnić się między platformami, wydaniami, regionami i wersjami builda. Jeśli źródło mówi tylko o grze ogólnie, nie przypisywać tej informacji bezwarunkowo wszystkim platformom.

### Import danych językowych ze sklepów

Dane z kart sklepów (np. Steam) mogą być źródłem deklaracji językowych, ale trzeba zachować rozróżnienie między:

- językami obsługiwanymi przez sam sklep;
- językami lokalizacji strony sklepowej konkretnej gry;
- językami obsługiwanymi w buildzie gry;
- pełnym audio;
- napisami.

Steamworks rozróżnia języki pełnej obsługi platformy od dodatkowych języków, które developer może zadeklarować jako obsługiwane przez grę. Steam wymaga także, aby języki deklarowane na karcie produktu faktycznie były dostępne w buildzie w zaznaczonym zakresie: interface, full audio lub subtitles. To dobry wzorzec modelowania, ale nie dowód, że inne platformy mają identyczne pola.

## 33.9. Sklepy, regiony i języki

W module Stores & Distribution:

- profil sklepu ma listę języków interfejsu;
- listing gry może mieć lokalizowane opisy i materiały;
- obsługa języka interfejsu sklepu nie oznacza dostępności gry w tym języku;
- ceny i waluty są właściwością regionu/rynku, nie języka;
- użytkownik może filtrować listingi według języka opisu sklepu i języków gry;
- należy odróżnić region wydania od locale tekstu.

## 33.10. Formatowanie regionalne

Wartości mają być formatowane odpowiednio do locale, ale ich wartości bazowe pozostają niezmienione.

Lokalizować:

- daty i godziny;
- separator dziesiętny i grupowanie tysięcy;
- waluty i ich symbole;
- kolejność imię/nazwisko tam, gdzie dotyczy nazw osób;
- liczby mnogie i formy porządkowe;
- jednostki miar;
- sortowanie tekstu;
- kalendarz i strefę czasową, jeśli ma to zastosowanie.

Nie przeliczać automatycznie kwoty finansowej tylko dlatego, że zmienił się język. Zmiana waluty wyświetlania wymaga osobnego mechanizmu konwersji, kursu, daty kursu i zachowania kwoty źródłowej.

Strefa czasowa jest preferencją użytkownika, a nie właściwością języka. Daty wydarzeń źródłowych należy przechowywać w UTC, gdy źródło podaje moment, wraz z oryginalnym tekstem/strefą, gdy jest to potrzebne.

Preferować natywne API `Intl` dla formatowania oraz rozwiązania wspierające pluralizację i reguły ICU. Nie budować własnych tabel separatorów i reguł gramatycznych.

## 33.11. RTL — języki od prawej do lewej

Wspierać co najmniej:

- arabski (`ar`);
- hebrajski (`he`);
- perski (`fa`);
- urdu (`ur`) w rejestrze języków i treściach, gdy pojawi się lokalizacja.

Wymagania:

- ustawiać `dir="rtl"` na odpowiednim kontenerze lub dokumencie;
- używać CSS logical properties (`margin-inline`, `padding-inline`, `inset-inline`), a nie zakładać wyłącznie lewego/prawego układu;
- odwracać nawigację i kolejność paneli tam, gdzie wymaga tego wzorzec RTL;
- poprawnie obsługiwać pola tekstowe, tabele, sortowanie i breadcrumbs;
- nie odwracać mechanicznie wykresów, ikon odtwarzania ani mapy, jeżeli zmieniłoby to ich znaczenie;
- zachować poprawne wyświetlanie identyfikatorów, URL, kodu, numerów i symboli walut w tekstach mieszanych;
- testować RTL screenshotami wizualnymi.

## 33.12. Projektowanie selektora języka

Selektor języka dostępny w topbarze i Settings:

- pole wyszukiwania języka;
- lista języków według nazw własnych;
- grupowanie według dostępności: Complete / In progress / Preview;
- oznaczenie wariantu regionalnego;
- brak obowiązkowych flag;
- podgląd aktualnie wybranego locale;
- szybki powrót do domyślnego języka.

Nie prezentować kilkudziesięciu języków w jednej rozwiniętej liście bez wyszukiwania. Na małych ekranach użyć pełnoekranowego lub dolnego panelu wyboru.

## 33.13. Biblioteka i18n i architektura tłumaczeń

Rekomendowany kierunek dla Next.js App Router:

- `next-intl` do routingu locale, słowników, interpolacji, formatowania i pluralizacji;
- komunikaty UI przechowywane w plikach JSON/TS w repozytorium lub w zarządzanym źródle tłumaczeń;
- typowane klucze i wspólne schematy;
- osobne namespace dla modułów.

Proponowana struktura:

```text
apps/web/messages/
├── en.json
├── pl.json
├── de.json
├── fr.json
├── es-ES.json
├── pt-BR.json
├── ja.json
├── ko.json
├── zh-Hans.json
└── ...

apps/web/src/i18n/
├── routing.ts
├── request.ts
├── navigation.ts
├── locale-registry.ts
└── fallback.ts

packages/i18n/
├── schemas/
├── scripts/
├── locale-data/
└── validation/
```

Namespace'y:

- `common` — przyciski, etykiety, ogólne komunikaty;
- `navigation` — sidebar, topbar, breadcrumbs;
- `atlas` — mapa i geografia;
- `companies` — katalog firm i profile;
- `games` — biblioteka i profile;
- `updates` — aktualizacje;
- `analytics` — wykresy i metryki;
- `stores` — sklepy i dystrybucja;
- `settings` — ustawienia;
- `errors` — błędy i komunikaty systemowe;
- `accessibility` — teksty dostępnościowe.

Teksty nie mogą być wpisywane na stałe bezpośrednio w komponentach. Wszystkie etykiety UI mają korzystać z kluczy tłumaczeń. Nazwy własne i dane źródłowe nie są automatycznie przerabiane przez mechanizm UI.

## 33.14. Workflow tłumaczeń i AI

AI może pomagać w:

- przygotowaniu wersji roboczej tłumaczenia;
- wykrywaniu brakujących kluczy;
- identyfikowaniu niespójnej terminologii;
- wskazywaniu długich tekstów, które mogą zepsuć layout;
- generowaniu propozycji opisów na bazie zatwierdzonych źródeł;
- sprawdzaniu zgodności terminologii w całym module.

AI nie może:

- samodzielnie oznaczać tłumaczenia jako oficjalnego;
- zmieniać kanonicznego tytułu gry;
- wymyślać brakujących faktów;
- usuwać kontekstu lub zastrzeżeń z tekstu źródłowego;
- publikować tłumaczenia krytycznych treści prawnych/finansowych bez kontroli.

Workflow:

1. Wykrycie brakującego lub zmienionego klucza.
2. Utworzenie zadania tłumaczeniowego.
3. Przygotowanie tłumaczenia człowieka lub sugestii AI.
4. Walidacja schematu, placeholderów i tagów.
5. Przegląd językowy.
6. Testy UI i długości tekstu.
7. Zatwierdzenie.
8. Publikacja i zmiana statusu na `complete`.
9. Przy zmianie tekstu bazowego — oznaczenie wersji docelowych jako `outdated`.

## 33.15. Skrypty i automatyzacja i18n

Proponowane komendy CLI:

```bash
# Wykrywanie i synchronizacja kluczy
pnpm i18n:extract
pnpm i18n:sync-keys

# Kontrola tłumaczeń
pnpm i18n:check
pnpm i18n:missing
pnpm i18n:unused
pnpm i18n:validate-locale-tags
pnpm i18n:validate-placeholders
pnpm i18n:validate-plurals

# Budowanie danych lokalizacyjnych
pnpm i18n:build
pnpm i18n:report
```

Każdy skrypt powinien:

- kończyć się niezerowym kodem, gdy znaleziono błąd blokujący;
- raportować dokładny plik i klucz;
- nie nadpisywać tłumaczeń bez jawnej operacji;
- obsługiwać dry-run;
- działać w CI.

## 33.16. Rozszerzenia bazy danych

Przykładowy logiczny model:

### `languages`

| Pole | Typ | Opis |
|---|---|---|
| `id` | UUID | Klucz główny |
| `iso_639_1` | CHAR(2)/nullable | Kod ISO 639-1 |
| `iso_639_3` | CHAR(3)/nullable | Kod ISO 639-3 |
| `name_en` | TEXT | Nazwa angielska |
| `autonym` | TEXT | Nazwa własna |
| `is_living` | BOOLEAN/nullable | Informacja, jeśli dostępna |

### `locales`

| Pole | Typ | Opis |
|---|---|---|
| `id` | UUID | Klucz |
| `bcp47_tag` | TEXT UNIQUE | Kanoniczny tag locale |
| `language_id` | UUID | Język bazowy |
| `script_code` | TEXT/nullable | Skrypt, np. Hans, Hant, Latn, Cyrl |
| `region_code` | TEXT/nullable | Region, np. US, GB, BR |
| `direction` | ENUM | ltr / rtl |
| `is_supported_ui` | BOOLEAN | Czy UI jest dostępne |
| `ui_translation_status` | ENUM | Status tłumaczenia |

### `content_localizations`

| Pole | Typ | Opis |
|---|---|---|
| `id` | UUID | Klucz |
| `entity_type` | TEXT | game, company, store, event itd. |
| `entity_id` | UUID | Identyfikator encji |
| `field_key` | TEXT | Pole, np. description |
| `locale_id` | UUID | Locale tłumaczenia |
| `content` | TEXT | Tekst |
| `translation_type` | ENUM | official, human_verified, community, machine_draft |
| `status` | ENUM | draft, review, approved, outdated |
| `source_language_id` | UUID | Język tekstu źródłowego |
| `source_id` | UUID | Źródło |
| `updated_at` | TIMESTAMPTZ | Aktualizacja |

### `game_language_support`

| Pole | Typ | Opis |
|---|---|---|
| `id` | UUID | Klucz |
| `game_release_id` | UUID | Konkretne wydanie |
| `locale_id` | UUID | Język / locale |
| `interface_supported` | BOOLEAN | Interfejs |
| `full_audio_supported` | BOOLEAN | Pełne audio |
| `subtitles_supported` | BOOLEAN | Napisy |
| `source_id` | UUID | Źródło |
| `verification_status` | ENUM | verified, reported, estimated, unknown |
| `observed_at` | TIMESTAMPTZ | Data obserwacji |

### Dodatkowe tabele

- `ui_locale_status` — postęp tłumaczenia per locale i namespace;
- `translation_jobs` — zadania i ich status;
- `translation_reviews` — zatwierdzenia / odrzucenia;
- `store_language_support` — języki sklepu i listingów;
- `localized_aliases` — oficjalne tytuły lokalne i aliasy encji;
- `locale_source_aliases` — mapowanie kodów dostawców na BCP 47.

Nie trzeba przechowywać wszystkich tekstów UI w bazie danych — podstawowe słowniki mogą być wersjonowane w repozytorium. Baza służy do rejestrowania statusów, treści redakcyjnych i danych wielojęzycznych, które muszą być aktualizowane niezależnie od deployu.

## 33.17. API i wyszukiwanie językowe

Przykładowe parametry API:

- `locale=pl` — język UI / żądana wersja treści;
- `content_language=ja` — język oryginalnej treści;
- `supported_language=pl` — filtr gier obsługujących polski;
- `interface_language=pl`;
- `audio_language=pl`;
- `subtitle_language=pl`;
- `store_page_language=de`.

Wyszukiwanie i filtrowanie muszą odróżniać tytuł kanoniczny, oficjalny tytuł lokalny, alias i tłumaczenie opisu.

Jeżeli wyszukiwarka znajduje tytuł w innym zapisie, powinna kierować do tego samego rekordu kanonicznego, o ile identyfikacja jest potwierdzona.

## 33.18. Fonty, Unicode i prezentacja tekstu

- zapewnić poprawne renderowanie Latin Extended, cyrylicy, greki, arabskiego, hebrajskiego, Hangul, kana i CJK;
- dobrać fallback fonty dla skryptów nieobsługiwanych przez podstawową rodzinę Geist/Inter;
- nie zakładać, że każdy font ma wszystkie glify;
- testować ligatury, diakrytyki, znaki łączone i tekst pionowy, jeśli będzie kiedyś wspierany;
- poprawnie obsługiwać wyszukiwanie bez rozróżniania wielkości liter, normalizację Unicode i diakrytyki;
- nie usuwać znaków diakrytycznych z wartości kanonicznych;
- używać odpowiednich reguł sortowania locale.

## 33.19. Testowanie i kryteria akceptacji

### Testy funkcjonalne

- [ ] Zmiana języka nie resetuje filtrów ani kontekstu mapy.
- [ ] URL zawiera poprawny locale.
- [ ] Bezpośrednie otwarcie linku w każdym obsługiwanym locale działa.
- [ ] Brakujące tłumaczenie uruchamia poprawny fallback.
- [ ] Selekcja `pt-BR` nie jest mapowana na `pt-PT`.
- [ ] `zh-Hans` i `zh-Hant` są rozróżniane.
- [ ] Gra może mieć osobne statusy interface, full audio i subtitles.
- [ ] Język sklepu nie jest mylony z językiem gry.
- [ ] Tytuły lokalne są aliasami, a nie niepotwierdzoną zmianą nazwy kanonicznej.

### Testy wizualne

- [ ] Długi tekst nie rozrywa kart i tabel.
- [ ] Sidebar działa w RTL.
- [ ] Dialogi i dropdowny zachowują poprawny kierunek.
- [ ] Numery, URL i kod są czytelne w tekście RTL.
- [ ] Fonty wyświetlają prawidłowe glify.
- [ ] Mobile language selector jest wygodny.

### Testy jakości tłumaczeń

- [ ] Brak krytycznych kluczy.
- [ ] Placeholdery są zgodne z tekstem źródłowym.
- [ ] Pluralizacja jest poprawna dla języka.
- [ ] Teksty finansowe i prawne są sprawdzone.
- [ ] Terminy produktowe są zgodne ze słownikiem.
- [ ] Status `complete` wymaga akceptacji i testów.

## 33.20. Roadmapa językowa

**MVP:**

- [ ] Architektura BCP 47 od pierwszego dnia.
- [ ] Pełny język bazowy `en`.
- [ ] Pełna polska lokalizacja `pl`.
- [ ] Selektor języka.
- [ ] Fallback.
- [ ] Właściwe formatowanie dat, liczb i walut.
- [ ] Rejestr języków i wariantów.
- [ ] Dane językowe gier rozdzielone na UI/audio/napisy.

**V1:**

- [ ] Niemiecki, francuski, hiszpański, portugalski, włoski.
- [ ] Japoński, koreański, chiński uproszczony i tradycyjny.
- [ ] Rosyjski, ukraiński, turecki, niderlandzki.
- [ ] RTL dla arabskiego i hebrajskiego.
- [ ] Panel statusów tłumaczeń.

**V1.x:**

- [ ] Czeski, słowacki, węgierski, rumuński, bułgarski i grecki.
- [ ] Duński, szwedzki, norweski, fiński.
- [ ] Indonezyjski, malajski, tajski, wietnamski, filipiński.
- [ ] Hindi, bengalski, perski.
- [ ] Chorwacki, serbski, słoweński, estoński, łotewski, litewski.
- [ ] Dalsze locale zgodnie z udziałem użytkowników i dostępnością tłumaczy.

**V2:**

- [ ] Wsparcie społecznościowych tłumaczeń przez kontrolowany workflow.
- [ ] Opcjonalna integracja z platformą tłumaczeń open source.
- [ ] Rozszerzenie locale i treści o kolejne języki.
- [ ] Wyszukiwanie wielojęzyczne i dopasowanie aliasów.

## 33.21. Ograniczenia i ryzyka

| Ryzyko | Rozwiązanie |
|---|---|
| Niekompletne tłumaczenia UI | Statusy i fallback; nie ogłaszać wersji jako kompletnej |
| Błędne tłumaczenia AI | Draft + review człowieka |
| Mieszanie języka UI i gry | Osobne tabele i filtry |
| Mieszanie regionu i języka | BCP 47 i niezależne kody regionów |
| Brak glifów | Fallback fonty i testy Unicode |
| RTL uszkadza układ | CSS logical properties i testy wizualne |
| Zmiana tekstu bazowego | Oznaczenie tłumaczeń jako outdated |
| Zbyt wiele wariantów | Zatwierdzony katalog locale i aliasy |
| Niespójne nazwy | Słownik terminologiczny i canonical names |
| Niepoprawne języki gry | Źródło, konkretne wydanie i odrębne poziomy wsparcia |

## 33.22. Ostateczne decyzje dla Internationalization

1. GAME INDUSTRY ATLAS jest wielojęzyczny od podstaw architektury.
2. `en` jest językiem bazowym, `pl` pierwszą pełną lokalizacją dodatkową.
3. Docelowo aplikacja ma obejmować co najmniej popularne języki wymienione w falach 1 i 2 oraz umożliwiać dodawanie pozostałych locale.
4. Wszystkie locale identyfikować przez BCP 47; ISO 639 służy jako dodatkowy identyfikator języka.
5. Język UI, język treści, lokalizacja strony sklepu i języki gry są osobnymi pojęciami.
6. W grach zapisywać osobno interfejs, pełne audio i napisy.
7. Tytuły lokalne przechowywać jako aliasy z regionem, a nie nadpisywać nazwę kanoniczną.
8. Tłumaczenia AI są wersjami roboczymi do czasu weryfikacji.
9. Wspierać RTL i skrypty Unicode od początku projektowania komponentów.
10. Język nie zmienia automatycznie waluty, państwa, strefy czasowej ani regionu użytkownika.
11. Selektor języka ma używać nazw własnych, nie samych flag.
12. Rejestr języków jest rozszerzalny i nie ogranicza się do listy interfejsów dostępnych na Steam.

> [!important] Zasada nadrzędna
> **Jedna encja może mieć wiele wersji językowych, ale zawsze zachowuje jeden kanoniczny rekord.** Język gry, język opisu, język sklepu i język dashboardu nigdy nie mogą być traktowane jako ta sama informacja.



# 34. Public Companies & Market Intelligence — giełdy, notowania i kondycja spółek

> [!summary] Cel modułu
> Pokazać, które przedsiębiorstwa z branży gier są notowane na giełdach, które działają jako prywatne spółki zależne, kto jest ich emitentem nadrzędnym oraz jak zmieniają się ich publiczne notowania, raporty finansowe i zdarzenia korporacyjne. Moduł ma charakter informacyjno-analityczny, a nie inwestycyjny.

## 34.1. Podstawowe rozróżnienie: studio, spółka, grupa i emitent

Nie wolno zakładać, że każde znane studio ma własny ticker. Często studio jest marką, oddziałem lub spółką zależną grupy kapitałowej. Z tego powodu model musi rozdzielać:

- `Company` — podmiot gospodarczy lub organizację;
- `Studio` — jednostkę tworzącą gry, która może być spółką, częścią grupy albo marką;
- `Brand` — markę używaną publicznie;
- `Issuer` — emitenta papieru wartościowego;
- `Security` — konkretny instrument finansowy, np. akcję lub ADR/GDR;
- `Listing` — notowanie danego instrumentu na konkretnej giełdzie;
- `Parent Company` — jednostkę nadrzędną;
- `Subsidiary` — spółkę zależną.

Przykładowe sytuacje, które system ma obsługiwać:

1. Studio jest bezpośrednio notowaną spółką — profil studia prowadzi do emitenta i jego papieru.
2. Studio należy do notowanej grupy — profil studia pokazuje „Not separately listed” oraz link do notowanej spółki nadrzędnej.
3. Marka należy do prywatnej spółki — nie pokazujemy fikcyjnego tickera.
4. Emitent ma kilka klas akcji lub kilka listingów — każdy instrument i rynek ma osobny rekord.
5. Firma zmieniła nazwę, ticker lub giełdę — zachowujemy historię, a nie nadpisujemy poprzedniego stanu.

Relacja właścicielska musi mieć okres obowiązywania (`valid_from`, `valid_to`), źródło i poziom potwierdzenia. Aktualna struktura grupy nie może być przypisywana wstecz do całej historii bez dowodu.

## 34.2. Zakres katalogu giełdowego

Katalog obejmuje giełdy i rynki, na których notowane są podmioty powiązane z branżą gier, np. developerzy, publisherzy, operatorzy sklepów, platformy, firmy technologiczne i ich spółki nadrzędne.

Zakres geograficzny jest globalny. Przykładowe rynki do obsługi w kolejnych etapach:

- USA: Nasdaq, NYSE oraz wybrane rynki pozagiełdowe wyłącznie wtedy, gdy źródła i sposób prezentacji są zgodne z prawem i warunkami danych;
- Polska: GPW i NewConnect;
- Wielka Brytania: London Stock Exchange i AIM;
- Europa: Euronext, Deutsche Börse/Xetra, SIX, Nasdaq Nordic i inne rynki po weryfikacji źródła;
- Japonia: Tokyo Stock Exchange;
- Korea Południowa: KRX;
- Hongkong: HKEX;
- Australia: ASX.

Lista nie oznacza, że każdy rynek ma bezpłatne API lub że wolno redystrybuować notowania. Źródło, licencja, częstotliwość i dostępność pól są weryfikowane osobno dla każdej giełdy.

## 34.3. Profil emitenta i papieru wartościowego

Profil emitenta powinien zawierać:

- nazwę prawną i nazwy poprzednie;
- identyfikatory CIK, LEI, ISIN, FIGI lub inne — tylko jeśli dostępne i zgodne z zakresem;
- giełdę/rynek oraz MIC;
- ticker/symbol;
- klasę akcji i typ instrumentu;
- walutę notowania;
- datę debiutu/listingu;
- obecny status: listed, suspended, delisted, merged, liquidated, unknown;
- datę i powód delistingu, jeśli potwierdzony;
- oficjalną stronę Investor Relations;
- ostatni raport roczny/kwartalny;
- strukturę własnościową i relacje ze studiami/markami;
- linki do strony emitenta na giełdzie i do regulatora.

Profil instrumentu powinien być osobny od profilu emitenta, ponieważ ten sam emitent może mieć kilka instrumentów, klas akcji lub listingów.

## 34.4. Notowania i metryki rynkowe

Dane rynkowe, jeśli są legalnie dostępne i objęte odpowiednią licencją, mogą obejmować:

- last price;
- previous close;
- open, high, low, close;
- bid/ask, jeśli umowa i źródło pozwalają na prezentację;
- wolumen i obrót;
- kapitalizację rynkową;
- zmianę procentową w sesji;
- zmianę 1D, 1W, 1M, 3M, 6M, YTD, 1Y i 5Y — z dokładną definicją okresu;
- 52-week high/low;
- liczbę akcji w obrocie i shares outstanding, jeśli źródło udostępnia;
- zdarzenia korporacyjne i dywidendy.

Nie wolno wyliczać market cap bez prawidłowej liczby akcji i aktualnej ceny tego samego instrumentu. Jeśli market cap pochodzi z dostawcy, zachować jego definicję i timestamp.

### Status świeżości notowania

Każda obserwacja musi mieć jeden z statusów:

- `realtime` — feed faktycznie dostarcza dane realtime i umowa pozwala na publiczne wyświetlenie;
- `delayed` — dane opóźnione, z podanym opóźnieniem w minutach lub według reguły dostawcy;
- `end_of_day` — dane zamknięcia sesji;
- `historical` — punkt historyczny;
- `stale` — przekroczony wewnętrzny próg świeżości;
- `unavailable` — źródło nie dostarczyło aktualizacji;
- `not_licensed_for_display` — dane nie mogą być pokazane publicznie w danym modelu licencyjnym.

UI nie może używać etykiety „Live” dla notowania delayed albo poprzedniego zamknięcia.

## 34.5. Analiza kondycji przedsiębiorstwa

W profilu firmy i emitenta rozdzielić dwie warstwy:

**A. Zachowanie instrumentu giełdowego**

- kurs, zmienność i obrót;
- wyniki w określonych okresach;
- kapitalizacja i korporacyjne zdarzenia;
- kalendarz raportów i dywidend.

**B. Wyniki operacyjne firmy**

- przychody;
- zysk/strata operacyjna;
- zysk/strata netto;
- cash flow;
- zadłużenie i środki pieniężne, jeśli raportowane;
- segmenty działalności;
- przychody z gier, usług, platform i innych segmentów, gdy raport wyodrębnia te dane;
- koszty rozwoju i marketingu, jeśli jawne;
- ujawnione liczby sprzedaży produkcji;
- komentarz zarządu, guidance i ryzyka — jako cytowane/odsyłane fakty, nie interpretacje GIA bez zastrzeżeń.

Cena akcji nie jest miarą jakości gry ani pełnym obrazem kondycji przedsiębiorstwa. Wykres notowania nie może być używany do automatycznego wnioskowania o sukcesie lub porażce konkretnej produkcji.

## 34.6. Raporty regulacyjne i Investor Relations

Każdy raport powinien mieć:

- emitenta i identyfikator;
- typ dokumentu (annual, interim, quarterly, current report, 10-K, 10-Q, 20-F, 6-K, 8-K itd.);
- okres sprawozdawczy;
- datę publikacji i pobrania;
- standard rachunkowości (IFRS, US GAAP, local GAAP lub inny);
- walutę;
- zakres konsolidacji (issuer, group, segment, subsidiary);
- link do oryginału;
- informacje o korekcie/restatement, jeśli występuje.

Dane SEC EDGAR są cennym źródłem dla emitentów raportujących do SEC, ale nie obejmują całego świata. Dla pozostałych rynków należy korzystać z regulatorów, giełd i oficjalnych serwisów Investor Relations.

## 34.7. Zdarzenia korporacyjne

Rejestrować:

- IPO/listing;
- delisting;
- zawieszenie i wznowienie obrotu;
- zmianę tickera/nazwy;
- split i reverse split;
- dywidendę;
- emisję nowych akcji;
- przejęcie, połączenie lub spin-off;
- zmianę klasyfikacji lub segmentu rynku.

Każde zdarzenie powinno mieć datę ogłoszenia, datę wejścia w życie, źródło, identyfikator instrumentu i ewentualne skutki dla historii cen. Po splicie wykresy historyczne muszą mieć jawnie opisane, czy ceny są skorygowane.

## 34.8. Model pozyskiwania danych i ograniczenia

Priorytet źródeł:

1. Oficjalna giełda lub regulator.
2. Oficjalne raporty emitenta i Investor Relations.
3. Licencjonowany dostawca danych rynkowych z prawem do publicznego wyświetlania.
4. Darmowe publiczne API i agregatory wyłącznie w zakresie ich warunków.

SEC EDGAR API udostępnia publiczne dane o zgłoszeniach i wybrane dane XBRL, a metadane submissions mogą zawierać tickery oraz giełdy emitenta. Euronext oferuje m.in. Web Services oraz rozwiązania realtime/delayed, a warunki dostępu i redystrybucji reguluje umowa market data. Nasdaq Daily List opisuje m.in. nowe listingi, delistingi, zmiany nazwy i symbolu, ale jest produktem z warunkami dostępu/subskrypcji. LSE oferuje osobne produkty realtime, historyczne i analityczne. Z tego powodu nie zakładać jednego bezpłatnego globalnego feedu.

**Nie scrapować stron giełd w celu omijania licencji lub paywalla.** Jeżeli brakuje prawa do publicznego pokazywania notowań, można zaprezentować link do oficjalnej strony emitenta/rynku i podstawowe dane identyfikacyjne z legalnego źródła, ale nie kopiować chronionego feedu.

## 34.9. Skrypty i harmonogramy rynku

- issuer metadata sync — raz dziennie w dni robocze lub według źródła;
- security/listing reconciliation — przy corporate actions i okresowym audycie;
- delayed/EOD market sync — według kontraktu i kalendarza sesji;
- realtime stream — tylko gdy istnieje umowa i infrastruktura; nie uruchamiać jako domyślnej opcji;
- filings monitor — polling źródła/regulatora z zachowaniem limitów;
- corporate actions sync — codziennie lub przy zdarzeniach;
- market freshness monitor — regularnie sprawdza wiek danych i oznacza staleness.

Joby muszą obsługiwać strefy czasowe giełd, dni wolne, aukcje, przerwy sesji i różnice w kalendarzach.

## 34.10. UI i porównania

- karta spółki: „Listed directly”, „Listed via parent”, „Private”, „Delisted” lub „Unknown”;
- karta papieru: ticker, giełda, waluta, status świeżości i timestamp;
- wykres ceny z oznaczeniem realtime/delayed/EOD;
- wykres wyników finansowych z okresem i walutą;
- sekcja raportów i zdarzeń korporacyjnych;
- powiązanie ze studiami, grami i sklepami;
- porównania spółek wyłącznie na porównywalnych okresach i definicjach.

Nie publikować rekomendacji kupna/sprzedaży, target prices, scoringu inwestycyjnego ani automatycznego „buy/sell”. To nie jest narzędzie doradztwa inwestycyjnego.

## 34.11. Kryteria akceptacji

- [ ] Studio nie jest automatycznie traktowane jako emitent.
- [ ] Powiązanie z parent company ma źródło i okres obowiązywania.
- [ ] Jeden emitent może mieć wiele papierów i listingów.
- [ ] Zmiana tickera nie usuwa starego symbolu z historii.
- [ ] Delisting i zawieszenie mają osobne statusy.
- [ ] Każda cena ma timestamp, walutę, giełdę i status świeżości.
- [ ] Publiczna prezentacja notowań ma potwierdzone prawa/licencję.
- [ ] Dane operacyjne nie są mylone z zachowaniem kursu akcji.
- [ ] Brak danych giełdowych jest pokazany jako `not_disclosed` lub `not_available`.

---

# 35. Awards & Recognition — nagrody, nominacje i historia wyróżnień

> [!summary] Cel modułu
> Zbudować globalne, historyczne archiwum nagród związanych z grami: od nominacji i shortlist po zwycięstwa, wyróżnienia specjalne, nagrody dla studiów, publisherów, zespołów i osób. Każda gra i każda firma ma mieć możliwość przeglądania nagród rok po roku.

## 35.1. Zakres

Moduł obejmuje:

- nagrody dla gier (Game of the Year, gatunkowe, techniczne, artystyczne, narracyjne, audio, dostępności, multiplayer itd.);
- nagrody dla studiów i firm (Studio of the Year, Best Developer, Best Publisher, Best Debut Studio itd.);
- nagrody dla zespołów i osób (reżyseria, scenariusz, aktorstwo, muzyka, osiągnięcia kariery, Pioneer, Ambassador);
- nagrody branżowe i specjalne;
- nominacje, finalistów, shortlisty, honorable mentions, zwycięzców i wyróżnienia;
- nagrody regionalne, platformowe, branżowe i publiczności.

Katalog nie powinien ograniczać się do jednego programu. Źródła startowe do integracji:

- The Game Awards;
- BAFTA Games Awards;
- D.I.C.E. Awards;
- Game Developers Choice Awards;
- Independent Games Festival (IGF);
- Golden Joystick Awards;
- Gamescom Awards;
- Japan Game Awards;
- Steam Awards;
- inne konkursy branżowe po weryfikacji organizatora, archiwum i praw.

Lista jest rozszerzalna. Program nie musi mieć publicznego API; dla stron z archiwum może być potrzebny kontrolowany importer lub ręczna weryfikacja.

## 35.2. Rozdzielanie lat

Każdy wpis musi rozróżniać:

- `edition_year` — rok edycji/ceremonii;
- `eligibility_year` — rok, z którego produkcje mogły kwalifikować się do konkursu;
- `ceremony_at` — rzeczywistą datę ceremonii;
- `nomination_published_at` — datę ogłoszenia nominacji;
- `result_published_at` — datę ogłoszenia wyniku.

Nie zakładać, że „nagroda 2026” oznacza grę wydaną w 2026. Programy mają różne okresy kwalifikacji i harmonogramy.

## 35.3. Statusy wpisu

- `winner` — zwycięzca;- `nominee` — oficjalny nominowany;
- `finalist` — finalista;
- `shortlisted` — na shortliście;
- `honorable_mention` — wyróżnienie;
- `special_recipient` — laureat nagrody specjalnej;
- `participant` — uczestnik/zgłoszony projekt, tylko jeśli program publikuje takie dane;
- `withdrawn` — wycofany;
- `disqualified` — zdyskwalifikowany, wyłącznie z wiarygodnym źródłem.

Nominacja nigdy nie może być przedstawiana jako wygrana. Statusów nie wolno mapować automatycznie na jeden „award count”.

## 35.4. Kogo można powiązać z wyróżnieniem

Odbiorcą nagrody może być:

- gra;
- studio;
- wydawca;
- firma;
- zespół;
- osoba;
- projekt studencki;
- wydarzenie lub inny podmiot wskazany przez organizatora.

Jedna nagroda może mieć wiele powiązań (np. gra i zespół twórców), ale każde powiązanie musi odpowiadać oficjalnemu opisowi organizatora. Nie przypisywać nagrody studiu wyłącznie dlatego, że studio jest developerem gry — sprawdzić, komu organizator faktycznie przyznał wyróżnienie.

## 35.5. Pola rekordu nagrody

- program/organizator;
- edycja i rok;
- nazwa kategorii;
- opis kategorii;
- nominowany projekt/odbiorca;
- status wyniku;
- miejsce/ranking, jeśli program go określa;
- data ogłoszenia i data ceremonii;
- tytuł gry i kanoniczny ID, jeśli dotyczy;
- developer/publisher powiązany z nagrodą, jeśli potwierdzony;
- osoby/zespoły, jeśli oficjalnie wyróżnione;
- źródłowy URL;
- data pobrania;
- data ostatniej weryfikacji;
- status wiarygodności;
- notatka dotycząca zmiany lub korekty wyniku.

## 35.6. Widoki

**Awards Overview**
- najnowsze zwycięstwa i nominacje;
- nadchodzące ceremonie;
- przegląd według organizatora;
- kategorie i lata;
- filtry: gra, studio, publisher, kraj, rok, status.

**Game Profile → Awards**
- pełna lista nagród gry w porządku chronologicznym;
- rok ceremonii, kategoria, organizator, status;
- osobne sumy dla wygranych i nominacji;
- źródło każdego wpisu.

**Company/Studio Profile → Awards & Recognition**
- nagrody dla przedsiębiorstwa/studia;
- nagrody otrzymane przez produkcje studia (jako oddzielna podsekcja, bez nieuprawnionego przypisania firmie nagrody);
- nagrody indywidualne osób związanych z firmą, gdy są publicznie powiązane i istotne.

**Awards by Year**
- archiwum każdej edycji;
- pełne kategorie i listy nominee/winner;
- link do oficjalnej strony edycji;
- oznaczenie niepełnego pokrycia.

## 35.7. Automatyczne pozyskiwanie

1. Monitorować oficjalne archiwa, strony programu i publiczne komunikaty.
2. Wykryć nową edycję, kategorię, nominację lub wynik.
3. Utworzyć `award_candidate`.
4. Dopasować grę, firmę, osobę i zewnętrzne ID.
5. Zachować oryginalne nazwy z komunikatu.
6. Porównać wpis z oficjalnym archiwum.
7. Zatwierdzić automatycznie tylko prosty, jednoznaczny wpis z oficjalnego źródła i poprawnym entity match; w innych przypadkach review.
8. Zapis zmian i aktualizacja profili.

IGDB może być źródłem pomocniczym, ponieważ schemat `games` zawiera pole `award_entries`. Nie może to zastąpić bezpośredniego źródła organizatora dla statusu winner/nominee i konkretnej edycji.

## 35.8. AI w module nagród

AI może odczytywać tabelę wyników, rozpoznawać kategorię i proponować dopasowanie gry/studia. Musi wskazywać oficjalny URL i dowód z dokumentu. Jeśli nazwa jest podobna do kilku gier lub studiów, rekord trafia do review. Nie generować rankingu „najbardziej nagradzanych gier” bez jawnej metodologii i osobnego rozróżnienia między kategoriami/programami.

## 35.9. Kryteria akceptacji

- [ ] Każda nagroda ma organizatora i edycję.
- [ ] Rok ceremonii i rok kwalifikacji są osobne.
- [ ] Zwycięzca jest oddzielony od nominowanych i finalistów.
- [ ] Każdy rekord ma źródło.
- [ ] Gra może mieć historię awards we wszystkich znanych latach.
- [ ] Studio i publisher nie otrzymują automatycznie nagrody należnej tylko grze.
- [ ] Archiwa niepełne są oznaczane jako incomplete, a nie jako brak nagród.
- [ ] Korekta oficjalnego wyniku jest zapisywana w historii.

---

# 36. Game Announcements Discovery — wykrywanie zapowiedzi i nowych gier

> [!summary] Cel modułu
> Automatycznie wykrywać nowe gry, zapowiedzi, zmiany statusu, developerów, publisherów i daty premier. System ma tworzyć uporządkowane rekordy z wielu źródeł, a nie polegać na ręcznym wpisywaniu każdej gry lub na jednym katalogu.

## 36.1. Źródła wykrywania

- IGDB: nowe lub zaktualizowane rekordy gier, statusy, release dates, involved companies i external IDs;
- Steam IStoreService: nowe/zmodyfikowane aplikacje w sklepie, z rozróżnieniem game, DLC, demo, software i innych typów;
- oficjalne strony developerów i publisherów;
- oficjalne newsroomy platform: PlayStation, Xbox, Nintendo, EA i innych;
- oficjalne strony wydarzeń/showcase'ów, jeśli pozwalają na wykorzystanie danych;
- komunikaty prasowe i RSS/Atom;
- źródła branżowe jako narzędzie odkrywania, ale nie jako jedyne potwierdzenie prawdziwości faktu.

Steam nie jest kompletnym źródłem wszystkich zapowiedzi: gra może zostać ogłoszona dużo wcześniej niż powstanie jej karta na Steam, może nie trafić na Steam albo być wydana wyłącznie na innych platformach. Z kolei katalog aplikacji sklepu zawiera również pozycje, które nie są pełnymi grami.

## 36.2. Cykl życia gry

Proponowane statusy:

- `candidate_detected` — system wykrył możliwy nowy rekord;
- `announced` — oficjalnie zapowiedziana;
- `in_development` — rozwój potwierdzony przez źródło;
- `release_window_announced` — znane okno premiery;
- `release_date_announced` — potwierdzona data premiery;
- `delayed` — oficjalnie przełożona;
- `early_access` — wydana we wczesnym dostępie;
- `released` — wydana;
- `cancelled` — oficjalnie anulowana;
- `on_hold` — oficjalnie wstrzymana;
- `unknown` — brak wystarczającej informacji.

Nie publikować plotek jako faktów. Jeśli system w przyszłości będzie archiwizował pogłoski, muszą być wyraźnie odseparowane od oficjalnego katalogu i nie mogą automatycznie tworzyć publicznego profilu gry.

## 36.3. Precyzja dat premier

Data premiery nie zawsze jest dokładnym dniem. Dla każdego wydania przechowywać:

- `release_date` — dokładna data, jeśli potwierdzona;
- `release_precision` — `day`, `month`, `quarter`, `year`, `window`, `tba`;
- `release_window_start` i `release_window_end`, jeśli znane;
- `release_region`;
- `platform_id`;
- `date_status` — announced, estimated, delayed, confirmed, unknown;
- `source_id`;
- `observed_at` i `verified_at`.

Nie konwertować „Q4 2027” na fikcyjną datę 1 października 2027. W kalendarzu prezentować odpowiednią precyzję.

## 36.4. Proces wykrywania i tworzenia gry

```mermaid
flowchart TD
  A[Official feeds / IGDB / Store catalogues] --> B[New or changed item]
  B --> C[Raw candidate record]
  C --> D[Normalize title, platform, date, company names]
  D --> E[External ID matching]
  E --> F[Duplicate detection]
  F --> G[Evidence & confidence]
  G --> H{Publish policy}
  H -->|Official source + clear identity + low risk| I[Create or update canonical game]
  H -->|Ambiguous entity/date/company| J[Human review]
  J --> I
  I --> K[Release Calendar + Company Profiles + Newsroom]
```

Wszystkie zmiany dat i statusów muszą być historyzowane, żeby pokazać, że gra była pierwotnie zaplanowana np. na rok X, a później oficjalnie przesunięta.

## 36.5. Deduplikacja i dopasowanie

Wykorzystać:

- zewnętrzne identyfikatory gry i aplikacji;
- oficjalną nazwę i alternatywne tytuły;
- oficjalną stronę gry;
- developer/publisher;
- platformy;
- daty i regiony;
- powiązane franczyzy;
- źródłowy URL.

Podobieństwo tytułu nie wystarcza do automatycznego scalenia. Wersja remake, remaster, sequel, port, demo i DLC mogą mieć odrębne rekordy z odpowiednią relacją.

## 36.6. Automatyczne przypisywanie studiów i wydawców

- Developer może zostać dodany tylko wtedy, gdy jest wskazany w oficjalnym źródle lub wiarygodnym rekordzie zewnętrznym.
- Publisher jest odrębną rolą i nie może być wywnioskowany z właściciela sklepu.
- Co-development, porting i supporting to osobne role.
- Jeżeli studio nie ma jeszcze profilu, utworzyć `company_candidate`, a nie zawsze od razu publikować kompletny profil.
- Nowa firma może zostać automatycznie opublikowana tylko przy jednoznacznym potwierdzeniu nazwy, działalności i oficjalnego źródła; dokładna lokalizacja wymaga niezależnego dowodu.

## 36.7. Kalendarz premier

Release Calendar powinien pokazywać:

- potwierdzone premiery dzienne;
- miesiące i kwartały dla nieprecyzyjnych dat;
- nadchodzące zapowiedzi bez daty;
- opóźnienia i anulowania;
- premiery według platform, regionów, developerów i publisherów;
- poziom potwierdzenia daty;
- datę ostatniej weryfikacji.

Dodać kalendarz listowy i miesięczny; nie wymagać od użytkownika logowania.

## 36.8. Kryteria akceptacji

- [ ] Import nowych gier działa przyrostowo.
- [ ] Stary Steam `ISteamApps/GetAppList` nie jest wybierany jako główne źródło, jeśli aktualna dokumentacja wskazuje `IStoreService/GetAppList`.
- [ ] Nie każda nowa aplikacja sklepu jest uznawana za grę.
- [ ] Zapowiedzi z innych platform niż Steam mogą być wykrywane.
- [ ] Developer i publisher mają oddzielne role.
- [ ] Data premiery zachowuje poziom precyzji.
- [ ] Opóźnienia i anulowania zapisują historię.
- [ ] Deduplikacja nie scala niejednoznacznych produkcji bez review.

---

# 37. GIA Newsroom — zautomatyzowany blog i redakcja branżowa

> [!summary] Cel modułu
> Prowadzić własny, wielojęzyczny newsroom z aktualnościami ze świata gier. System automatycznie monitoruje źródła, wykrywa tematy, grupuje powtarzające się publikacje i tworzy drafty, ale publikuje wyłącznie informacje przechodzące odpowiednią kontrolę jakości.

## 37.1. Rodzaje materiałów

- Game Announcements — zapowiedzi nowych gier.
- Release News — premiery, przesunięcia i anulowania.
- Game Updates — patche, hotfixy, duże aktualizacje.
- Studio News — powstanie, zmiana struktury, nowa siedziba, przejęcia i inne istotne wydarzenia.
- Publisher News — zapowiedzi wydawnicze i zmiany w katalogach.
- Business & Financial News — raporty, wyniki i zdarzenia korporacyjne.
- Awards News — nominacje, laureaci, shortlisty.
- Store & Platform News — zmiany warunków sklepów, prowizji, platform i usług.
- Industry Analysis — autorskie analizy na podstawie danych GIA.
- Monthly Briefing — miesięczne podsumowania.
- Behind the Game — materiały o procesie produkcji, wywiady i dokumentacja.

## 37.2. Klasy źródeł

**Primary / Official**

- strony i newsroomy developerów;
- strony publisherów;
- oficjalne blogi platform;
- oficjalne komunikaty giełdowe i raporty emitentów;
- organizatorzy nagród;
- strony wydarzeń i konferencji;
- oficjalne feedy gier.

**Independent / Industry Press**

- redakcje specjalizujące się w grach i gamedevie;
- wywiady, raporty i analizy branżowe;
- niezależne bazy i serwisy branżowe, których zasady użycia zostały sprawdzone.

Źródła oficjalne potwierdzają, co dana firma lub organizacja ogłosiła. Nie są automatycznie niezależnym komentarzem do własnych działań. W materiałach analitycznych należy rozdzielać komunikat firmy od niezależnej interpretacji.

## 37.3. Rejestr źródeł newsroomu

Każde źródło ma:

- nazwę i wydawcę;
- typ (official, press, regulator, awards, store, community);
- feed/API URL;
- kraj/język;
- obszary tematyczne;
- status aktywności;
- warunki korzystania i atrybucji;
- dozwolony zakres pobierania i przechowywania;
- limity i częstotliwość sprawdzania;
- czas ostatniego sukcesu;
- datę ostatniej weryfikacji warunków;
- poziom zaufania dla określonych typów faktów.

Każdy feed musi być monitorowany. Martwy endpoint nie może po cichu przestać działać.

## 37.4. Pipeline redakcyjny

```mermaid
flowchart TD
  A[RSS / Atom / API / approved source] --> B[Metadata ingestion]
  B --> C[Canonical URL + fingerprint]
  C --> D[Story clustering]
  D --> E[Entity matching]
  E --> F[Fact extraction with evidence]
  F --> G[AI draft / summary]
  G --> H[Risk & source validation]
  H --> I{Publication policy}
  I -->|Low-risk, official, unambiguous| J[Auto-publish eligible update]
  I -->|Editorial or high-impact| K[Editor review]
  K --> L[Publish / reject / request source]
  J --> M[Newsroom]
  L --> M
```

## 37.5. Zasady automatycznej publikacji

**Możliwa automatyczna publikacja (po przejściu walidacji):**

- krótka, strukturalna karta zdarzenia „gra oficjalnie zapowiedziana” z bezpośredniego źródła producenta;
- potwierdzona zmiana daty premiery;
- oficjalnie ogłoszony wynik nagrody;
- oficjalny patch/update z linkiem do oryginału;
- techniczny komunikat o aktualizacji rekordu bazy, np. „dodano 18 nowych gier do katalogu” — bez przedstawiania tego jako wiadomości rynkowej.

Automatyczna publikacja oznacza wyłącznie zatwierdzony szablon faktograficzny z linkiem do źródła. **Autorskie artykuły i narracyjne podsumowania napisane lub redagowane przez AI wymagają akceptacji redaktora**, nawet jeśli dotyczą prostego wydarzenia. Nie używać AI do automatycznego generowania clickbaitowych tytułów.

**Wymaga redaktora:**

- przejęcia i zamknięcia studiów;
- zwolnienia, restrukturyzacje i konflikty pracownicze;
- wyniki finansowe i interpretacje giełdowe;
- kontrowersje, oskarżenia i spory prawne;
- szacunki sprzedaży, budżety i rentowność;
- doniesienia o anulowaniu lub wstrzymaniu gry, jeśli nie ma bezpośredniego oficjalnego potwierdzenia;
- analizy porównawcze oraz wnioski o kondycji rynku.

W przypadku wydarzeń istotnych lub spornych wymagane są co najmniej dwa niezależne, wiarygodne źródła albo jedno bezpośrednie źródło pierwotne plus weryfikacja redaktora. Liczba źródeł nie zastępuje oceny ich jakości.

## 37.6. Zasady praw autorskich i atrybucji

- Nie kopiować pełnych artykułów z zewnętrznych mediów.
- Własny tekst ma być oryginalnym, krótkim podsumowaniem faktów, a nie parafrazą linijka po linijce.
- Zachować tytuł źródłowy, autora/wydawcę, datę publikacji i link.
- Cytować tylko krótkie fragmenty, gdy jest to potrzebne i prawnie dopuszczalne.
- Nie pobierać ani nie publikować zdjęć i artworków bez sprawdzenia licencji/zgody.
- Przechowywać metadane i krótkie excerpt tylko w granicach warunków źródła.
- Indie DB wymaga odpowiedniej atrybucji przy wykorzystaniu feedów; warunki konkretnego feedu muszą być zapisane w rejestrze.
- Każdy materiał ma widoczny link „Original source”.

## 37.7. Strona artykułu

Każdy materiał ma:

- tytuł i krótki lead;
- kategorię i tagi;
- datę publikacji GIA;
- datę wydarzenia (jeśli inna);
- autora lub oznaczenie „GIA Editorial”;
- oznaczenie AI-assisted, gdy AI pomagało przygotować draft;
- status weryfikacji;
- powiązane gry, firmy, sklepy, giełdy lub nagrody;
- listę źródeł;
- datę ostatniej korekty;
- historię istotnych poprawek.

Artykuł nie może wyglądać jak oryginalny komunikat danej firmy, jeżeli jest opracowaniem GIA.

## 37.8. News Feed i personalizacja

Filtry:

- category;
- game/company/store/award;
- country/region;
- source type;
- language;
- date range;
- official vs independent;
- verified vs draft (draft tylko dla redakcji).

Dodać widok „Latest”, „Announcements”, „Updates”, „Business”, „Awards” i „Industry”. Na publicznej stronie nie pokazywać wewnętrznych notatek redakcyjnych.

## 37.9. Obsługa błędów i korekt

- możliwość oznaczenia materiału jako corrected, updated lub retracted;
- widoczna nota o korekcie;
- zachowanie poprzedniej wersji w `editorial_revisions`;
- nie usuwać historii po otrzymaniu sprostowania;
- w przypadku konfliktu źródeł wstrzymać publikację i dodać status `disputed`.

## 37.10. Kryteria akceptacji

- [ ] Każdy artykuł ma oryginalne źródła.
- [ ] Duplikaty z kilku feedów są grupowane.
- [ ] Data zdarzenia nie jest mylona z datą publikacji.
- [ ] AI tworzy draft, nie jest automatycznym źródłem faktów.
- [ ] Wysokiego ryzyka treści wymagają redaktora.
- [ ] Artykuły nie kopiują pełnych tekstów ani nieuprawnionych grafik.
- [ ] Materiały mają korekty i historię zmian.

---

# 38. Monthly Industry Reports — cykliczne raporty branżowe

> [!summary] Cel modułu
> Co miesiąc publikować przejrzysty raport o ciekawych i ważnych zmianach w branży gier: nowych zapowiedziach, premierach, wynikach sprzedaży ujawnionych przez firmy, raportach giełdowych, nagrodach, przejęciach, sklepach i zmianach platform. Raporty mają pokazywać to, co rzeczywiście wynika z danych GIA, z jawnym zakresem pokrycia.

## 38.1. Typy raportów

- Monthly Global Industry Briefing — ogólny przegląd miesiąca.
- Game Releases & Announcements — nowe zapowiedzi i premiery.
- Sales & Commercial Disclosures — publicznie ujawnione wyniki sprzedaży i przychodów.
- Public Companies & Markets — raporty, notowania i ważne zdarzenia spółek notowanych.
- Studio & Publisher Watch — nowe studia, przejęcia, zmiany właścicielskie, nowe oddziały i potwierdzone zamknięcia.
- Awards & Recognition — nominacje, zwycięstwa i sezon nagród.
- Stores & Distribution — zmiany prowizji, opłat, warunków i katalogów, jeśli potwierdzone.
- Game Updates & Live Services — większe aktualizacje, rozszerzenia i wydarzenia po premierze.
- Regional Focus — pogłębiony przegląd wybranego kraju/regionu.

## 38.2. Co może znaleźć się w raporcie miesięcznym

**Najważniejsze wydarzenia**
- oficjalne zapowiedzi nowych gier;
- premiery i przełożenia;
- istotne aktualizacje i DLC;
- ważne wydarzenia branżowe.

**Studia i wydawcy**
- nowo dodane i nowo potwierdzone studia;
- powstanie nowych przedsiębiorstw;
- przejęcia, fuzje i zmiany właścicielskie;
- publicznie ogłoszone otwarcia/zamknięcia lokalizacji;
- publicznie dostępne zmiany w strukturze firmy.

**Sprzedaż i wyniki**
- oficjalnie ujawnione liczby sprzedanych kopii;
- oficjalne przychody i wyniki segmentów;
- publiczne raporty kwartalne/roczne;
- estymacje zewnętrzne w odrębnej sekcji, z metodologią i dużym oznaczeniem `Estimated`.

**Spółki giełdowe**
- ważne wyniki raportowane przez emitentów gamingowych;
- debiuty, delistingi, zmiany tickerów i zdarzenia korporacyjne;
- zmiany notowań tylko z dozwolonych źródeł i z oznaczeniem opóźnienia.

**Nagrody**
- nowe nominacje;
- zwycięzcy i wyniki ceremonii;
- liczba nagród i nominacji per program/edycja, bez nieuprawnionego łączenia różnych kategorii.

**Sklepy i platformy**
- zmiany warunków dystrybucji;
- oficjalne zmiany publicznych prowizji i opłat;
- ważne zmiany polityk platform;
- nowe regiony lub oficjalne rozszerzenia dostępności.

## 38.3. Metodologia i zakres

Każdy raport musi zawierać:

- okres raportowania (np. 2027-01-01 do 2027-01-31);
- `data_cutoff_at` — moment, do którego uwzględniono dane;
- datę wygenerowania i publikacji;
- listę źródeł i ich status;
- metodologię liczenia każdej metryki;
- zakres geograficzny;
- coverage: ile źródeł i rekordów było dostępnych;
- rozdzielenie danych official, calculated i estimated;
- ograniczenia i brakujące dane;
- wersję raportu i historii korekt.

Nie używać określeń „najlepiej sprzedające się gry na świecie”, jeśli dane obejmują jedynie publiczne ujawnienia lub wybrany sklep. Wtedy tytuł powinien brzmieć np. „Najważniejsze publicznie ujawnione wyniki sprzedaży w styczniu”, a wykres ma pokazywać tylko porównywalne dane.

## 38.4. Automatyzacja przygotowania raportu

1. Na koniec okresu wykonać kontrolowany snapshot kanonicznej bazy i tabel metryk.
2. Sprawdzić kompletność źródeł i opóźnienia.
3. Wybrać wydarzenia, które weszły w okres.
4. Usunąć duplikaty i zdarzenia wycofane.
5. Obliczyć metryki według wersjonowanych definicji.
6. Wygenerować draft tekstu i wykresów.
7. Sprawdzić cytowania, wartości i jednostki.
8. Przekazać do review redakcyjnego.
9. Opublikować stronę HTML i plik eksportowy (PDF/Markdown), jeśli prawa do danych/assetów pozwalają.
10. Zachować snapshot, pliki wejściowe i wersję metodologii.

**AI nie może wymyślać ciekawostek ani uzupełniać braków.** Może redagować opis na podstawie zatwierdzonych rekordów. Wszystkie istotne twierdzenia muszą prowadzić do źródła.

## 38.5. Harmonogram miesięczny

- początek kolejnego miesiąca: zamknięcie okresu i kontrola synchronizacji;
- pierwsze dni robocze: draft danych i metryk;
- po sprawdzeniu spóźnionych raportów i źródeł: redakcja oraz publikacja;
- późniejsze sprostowania: nowa wersja raportu z changelogiem.

Docelowy termin publikacji można ustalić operacyjnie po poznaniu opóźnień źródeł. Lepiej opublikować raport kilka dni później z pełnym cutoffem niż wcześnie z niekompletnymi danymi.

## 38.6. Archiwum i porównywanie raportów

- raporty per miesiąc i rok;
- wyszukiwanie po kraju, grze, firmie, sklepie i temacie;
- porównywanie miesiąc do miesiąca tylko przy zgodnej metodologii;
- raport roczny jako agregacja miesięcy z kontrolą duplikatów;
- historia korekt;
- eksport danych tabelarycznych w formacie, którego licencja na dane pozwala użyć.

## 38.7. Kryteria akceptacji

- [ ] Raport ma wyraźny okres i cutoff.
- [ ] Każda metryka ma źródło i definicję.
- [ ] Estymacje są oddzielone od oficjalnych danych.
- [ ] Raport może być oznaczony jako provisional.
- [ ] Wersje i korekty są zachowane.
- [ ] Podsumowanie nie sugeruje kompletności globalnego rynku, gdy dane są częściowe.
- [ ] Proces generowania nie obciąża API publicznego w godzinach szczytu.

---

# 39. Live Data Operations — aktualność, automatyzacja i niezawodność

> [!important] Co oznacza „aktualne dane”
> Nie istnieje jeden globalny feed obejmujący w czasie rzeczywistym wszystkie firmy, sklepy, gry, nagrody, raporty, adresy i giełdy. Część źródeł aktualizuje dane natychmiast, część raz dziennie, część dopiero po oficjalnym raporcie, a część nie udostępnia danych wcale. GIA musi maksymalizować aktualność, ale zawsze pokazywać rzeczywistą datę i stan danych.

## 39.1. Zasada architektury

Automatyzacja działa na serwerze i w workerach, niezależnie od przeglądarki. Frontend nie odpytuje bezpośrednio wszystkich zewnętrznych API i nie uruchamia importów przy otwarciu strony.

Wszystkie źródła przechodzą przez ten sam kontrolowany pipeline:

1. `source registry` — rejestr i warunki;
2. scheduler — uruchamia zadanie zgodnie z polityką źródła;
3. connector — pobiera dane przez udokumentowane API/feed;
4. cursor — wznawia import od ostatniego przetworzonego punktu;
5. raw observation — zapisuje dopuszczalne metadane i snapshot;
6. normalization — normalizuje daty, waluty, nazwy i ID;
7. entity resolution — dopasowuje kanoniczne encje;
8. validation — sprawdza schema, dowody i reguły;
9. publication policy — auto-publish albo review;
10. transaction/outbox — zapisuje zmianę i zdarzenie;
11. cache/search refresh — odświeża indeksy i cache;
12. SSE/event delivery — informuje otwarte dashboardy o zmianie;
13. monitoring — mierzy świeżość i błędy.

## 39.2. Warstwa świeżości danych

Każdy rekord lub metryka powinna mieć — adekwatnie do typu źródła — następujące pola:

- `source_published_at` — kiedy źródło opublikowało informację;
- `event_at` — kiedy wydarzenie faktycznie miało miejsce;
- `observed_at` — kiedy GIA zaobserwował dane;
- `ingested_at` — kiedy zapisano je w systemie;
- `verified_at` — kiedy je sprawdzono;
- `last_checked_at` — kiedy ostatnio sprawdzono źródło;
- `valid_from` i `valid_to` — okres obowiązywania danych;
- `freshness_state` — stan aktualności;
- `source_status` — stan źródła.

Nie wszystkie pola muszą wystąpić w każdym rekordzie, ale model nie może łączyć daty zdarzenia, daty publikacji i daty importu w jedno pole.

## 39.3. Statusy aktualności

| Status | Znaczenie | UI |
|---|---|---|
| `live` | Dane strumieniowe realtime z dozwolonym wyświetlaniem | Live + timestamp |
| `delayed` | Dane z opóźnieniem dostawcy | Delayed by N min |
| `latest_available` | Ostatni dostępny oficjalny stan/raport | As of [date] |
| `recently_checked` | Źródło sprawdzone, brak nowej zmiany | Last checked [date] |
| `stale` | Przekroczony próg świeżości | Stale warning |
| `source_unavailable` | Źródło chwilowo nie odpowiada | Source unavailable |
| `not_disclosed` | Informacja nie została publicznie ujawniona | Not publicly disclosed |
| `unknown` | Nie udało się ustalić stanu | Unknown |

Status `live` może zostać nadany tylko źródłu, którego faktyczna technologia, umowa i timestamp potwierdzają realtime.

## 39.4. Polityka świeżości per domena

Wartości są początkowymi celami operacyjnymi. Harmonogram musi uwzględniać limity dostawcy, prawo do użycia i częstotliwość aktualizacji źródła.

| Domena | Docelowe sprawdzanie | Publiczny opis |
|---|---|---|
| Notowania realtime | ciągły stream, tylko jeśli licencjonowany | Live, źródło i timestamp |
| Notowania delayed | cykl według umowy i podanego opóźnienia | Delayed by N min |
| Notowania EOD | po zakończeniu sesji i publikacji danych | Previous close / EOD |
| Filing/raport emitenta | event/polling w dni robocze | Latest filing as of date |
| Official announcements | 15–60 min albo częstotliwość dozwolona przez feed | Source checked at |
| Steam news | cyklicznie dla monitorowanych AppID; interwał zależny od limitu i wolumenu | Last source update |
| Game catalog metadata | przyrostowo co 6–24h lub według API | Last synced |
| Store listings/prices | co 6–24h tylko jeśli źródło i warunki pozwalają | Price observed at |
| Company profiles | codzienna kontrola kluczowych pól, pełny audyt okresowy | Last verified |
| Office locations | okresowo, np. co 30–90 dni, plus sygnały zmian | Address last checked |
| Awards | częściej w okresie nominacji/ceremonii; poza sezonem rzadziej | Archive last checked |
| Newsroom | polling per feed, np. 15–60 min, z rate limit | Feed last checked |
| Monthly reports | po zamknięciu okresu i zebraniu źródeł | Data cutoff |

Jeśli źródło nie ma nowych danych, nie należy aktualizować `source_published_at`; aktualizuje się tylko `last_checked_at`.

## 39.5. Przyrostowa synchronizacja

- Preferować `updated_since`, `if_modified_since`, ETag, Last-Modified, cursory i feed GUID.
- Zachowywać ostatni udany cursor per źródło i typ encji.
- Nie wykonywać pełnego importu tysięcy rekordów przy każdym cyklu.
- Pełny reconciliation wykonywać rzadziej i z limitami batch/concurrency.
- Przy źródłach bez cursorów używać window overlap i deduplikacji, żeby nie zgubić publikacji na granicy czasu.
- Aktualizować wyłącznie zmienione pola; nie nadpisywać wartości zweryfikowanej lepszym źródłem gorszej jakości bez reguły conflict resolution.

## 39.6. Odporność i ochrona przed przeciążeniem

Obowiązkowo:

- idempotency key dla każdego joba i import item;
- unikalne ograniczenia w DB na identyfikator źródłowy;
- retry z exponential backoff i jitter;
- osobne limity na każde API i konto;
- token bucket / leaky bucket dla rate limiting;
- circuit breaker dla źródła, które stale zawodzi;
- concurrency limits globalne i per source;
- batch size ograniczony według czasu i pamięci;
- dead-letter queue po wyczerpaniu prób;
- możliwość manual replay i dry run;
- job lease/heartbeat i wykrywanie zawieszonych workerów;
- transakcje dla zmian kanonicznych;
- transactional outbox dla zdarzeń po commit;
- kontrola konfliktów i optymistyczne versioning;
- backpressure — ograniczenie nowych zadań, gdy kolejka lub baza są przeciążone.

Nie używać nieograniczonego `Promise.all` do pobierania setek/tysięcy rekordów. Nie wykonywać ciężkich zapytań mapowych ani pełnego raportowania podczas requestu użytkownika.

## 39.7. Aktualizacje dashboardu bez przeładowania

Po zapisaniu zatwierdzonego rekordu:

1. worker zapisuje zmianę i event w transakcji;
2. dispatcher publikuje event do kanału powiadomień;
3. frontend otrzymuje `entity.updated`, `game.announced`, `award.published`, `market.quote.updated`, `report.published` lub `news.published`;
4. TanStack Query unieważnia odpowiednie query keys;
5. widok odświeża tylko zmienione komponenty.

Preferowany mechanizm dla jednostronnych aktualizacji serwer → przeglądarka: Server-Sent Events (SSE). WebSocket stosować tylko wtedy, gdy jest potrzebna komunikacja dwukierunkowa lub wysoka częstotliwość. Nie otwierać osobnego streamu dla każdej karty/komponentu — korzystać ze wspólnego kanału użytkownika/obszaru.

Jeśli połączenie zostanie zerwane, frontend wraca do normalnego fetch/cache i odświeża stan po ponownym połączeniu.

## 39.8. Cache i optymalizacja

- Cache odpowiedzi publicznego API z kluczem zawierającym filtry, locale, wersję danych i zakres geograficzny.
- `stale-while-revalidate` dla list i profili, gdzie dopuszczalny jest krótki czas opóźnienia.
- ETag/If-None-Match oraz Last-Modified, jeśli obsługiwane.
- Cache map tiles i geometrii niezależnie od danych firm.
- Cache klastrów i agregacji mapowych; nie tworzyć klastrów po stronie klienta dla całej globalnej bazy.
- Wyszukiwanie i filtrowanie wykonywać po stronie serwera.
- Indeksy B-tree, GIN/trigram dla tekstu i GiST dla geometrii.
- Wirtualizacja tabel i paginacja cursor-based dla dużych zbiorów.
- Materiałowane agregacje dla ciężkich dashboardów; odświeżanie w tle.
- Obrazy w rozmiarach responsywnych, lazy loading i prawidłowe cache headers.

## 39.9. Separacja priorytetów kolejek

Zalecane kolejki:

- `critical-source-events` — krytyczne zmiany źródłowe, bez masowych importów;
- `market-data` — notowania i zdarzenia rynkowe z własnymi limitami;
- `game-catalog` — gry, wydania i metadata;
- `announcements` — zapowiedzi i zmiany dat;
- `news-ingestion` — RSS/Atom i newsroomy;
- `awards` — nominacje i wyniki;
- `company-data` — firmy i lokalizacje;
- `finance-filings` — raporty i dane finansowe;
- `monthly-reports` — agregacje i redakcja;
- `maintenance` — audyty, link checks, refresh indeksów i housekeeping.

Dzięki temu awaria importu dużej bazy gier nie blokuje notowań, oficjalnych zapowiedzi lub publikacji raportu.

## 39.10. Monitoring i alerty

Monitorować:

- `source_last_success_at`;
- `source_last_error_at`;
- `source_cursor_lag`;
- queue depth i age of oldest job;
- retry rate i dead-letter count;
- rekordy utworzone/zmienione/odrzucone;
- duplikaty i konflikty;
- freshness per domena i per źródło;
- czas requestów API P50/P95/P99;
- czas query i locki bazy;
- pool połączeń i limity;
- pamięć i CPU workerów;
- cache hit ratio;
- liczbę błędów frontendu i stream reconnects;
- koszty dostawców API i LLM.

Alerty: feed bez sukcesu w ustalonym czasie, gwałtowny wzrost błędów, zbyt duża kolejka, duplikaty, skok kosztów, źródło zmieniło schemat odpowiedzi, worker nie wysyła heartbeat.

## 39.11. Zasady awarii

- Jeśli źródło nie odpowiada, zachować ostatnią poprawną wartość i oznaczyć ją `stale`/`source_unavailable`.
- Nie kasować rekordów po pojedynczym błędzie źródła.
- Nie zmieniać `verified_at` bez realnej weryfikacji.
- Nie publikować częściowego raportu bez statusu `provisional`.
- Nie blokować całej aplikacji z powodu jednego connectora.
- Przy zmianie schematu źródła zatrzymać tylko dany connector, uruchomić alert i zachować surowy bezpieczny payload, jeśli warunki pozwalają.
- Po naprawie wznowić od ostatniego bezpiecznego cursora i przeprowadzić reconciliation.

## 39.12. Kryteria akceptacji

- [ ] Przeglądarka nie odpytuje bezpośrednio wszystkich źródeł.
- [ ] Import jest incremental i idempotent.
- [ ] Każde źródło ma własne limity i freshness policy.
- [ ] Dane stale są oznaczone, a nie usuwane.
- [ ] Realtime jest używane wyłącznie przy rzeczywistym realtime i prawie do wyświetlania.
- [ ] SSE/event update nie wymaga pełnego przeładowania dashboardu.
- [ ] Kolejki są izolowane priorytetami.
- [ ] Job może zostać bezpiecznie wznowiony.
- [ ] Awaria jednego źródła nie blokuje całego serwisu.
- [ ] Dashboard pozostaje responsywny podczas dużych importów.

---

# 40. Brand Identity & Logo — znak, warianty i użycie w aplikacji

## 40.1. Oryginalny asset

Oficjalny plik otrzymany od właściciela projektu:

- ścieżka Obsidian: `assets/game-industry-atlas-logo.webp`;
- ścieżka aplikacji: `apps/web/public/brand/game-industry-atlas-logo.webp`;
- format: WebP;
- charakter: biały geometryczny znak na czarnym tle z pikselową/fragmentaryczną krawędzią;
- zasada: przechowywać oryginał bez strat i bez modyfikowania źródłowego pliku.

> [!note] Podgląd logo
> ![[assets/game-industry-atlas-logo.webp|520]]

## 40.2. Zastosowanie

- Sidebar: znak w odpowiednim rozmiarze obok nazwy GAME INDUSTRY ATLAS; jeśli drobne elementy tracą czytelność, przygotować osobny wariant ikony po akceptacji.
- Login/empty state: pełny znak na ciemnym tle.
- README i GitHub: logo w nagłówku README, z alt text.
- Obsidian: logo w pierwszej części dokumentu.
- Favicon: osobny, prostszy asset, nie automatycznie zmniejszona wersja, jeśli utraci czytelność.
- Social preview: osobny layout z wordmarkiem, tagline i logo.

## 40.3. Ochrona spójności

- Zachować proporcje, margines ochronny i kontrast.
- Nie dodawać gradientu, outline, cienia ani efektów 3D.
- Nie umieszczać znaku na wzorzystym tle.
- Nie zmieniać bieli na czerwień tylko dlatego, że akcent aplikacji jest czerwony; kolor logo i kolor interfejsu mają odrębne role.
- Nie usuwać pikselowej faktury i nie wygładzać krawędzi bez nowego pliku zaakceptowanego przez właściciela.
- Nie wykorzystywać logotypów firm i gier jako elementów brandingu GIA.

## 40.4. Deliverables brandingu

W późniejszym etapie (po zatwierdzeniu przez właściciela) można przygotować:

- wariant ikony do 16/32/48 px;
- favicon SVG/PNG;
- wordmark poziomy;
- wersję monochromatyczną dla jasnego motywu;
- social preview 1200×630;
- zestaw SVG/PNG/WebP oraz README z zasadami użycia.

Nie należy automatycznie generować tych wariantów w sposób zmieniający oryginalny projekt. Oryginał pozostaje master assetem.

---

# 41. GitHub Operations — repozytorium, CI/CD i automatyzacja rozwoju

## 41.1. Repozytorium jako źródło prawdy dla kodu

Wszystkie elementy aplikacji, migracje, skrypty, workflowy, testy, dokumentacja, design tokens i assety stworzone przez projekt powinny być wersjonowane w GitHub. Dane pozyskane od zewnętrznych dostawców nie trafiają automatycznie do repozytorium — ich licencje, rozmiar, prywatność i prawo do redystrybucji muszą być sprawdzone.

## 41.2. Rozszerzona struktura repozytorium

```text
game-industry-atlas/
├── apps/
│   ├── web/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   │   ├── atlas/
│   │   │   ├── companies/
│   │   │   ├── geography/
│   │   │   ├── games/
│   │   │   ├── announcements/
│   │   │   ├── awards/
│   │   │   ├── markets/
│   │   │   ├── stores/
│   │   │   ├── newsroom/
│   │   │   ├── reports/
│   │   │   └── analytics/
│   │   └── public/brand/game-industry-atlas-logo.webp
│   └── worker/
│       └── src/
│           ├── connectors/
│           ├── collectors/
│           ├── normalizers/
│           ├── validators/
│           ├── deduplication/
│           ├── pipelines/
│           ├── schedulers/
│           ├── newsroom/
│           ├── reports/
│           └── monitoring/
├── packages/
│   ├── ui/
│   ├── database/
│   ├── schemas/
│   ├── search/
│   ├── data-sources/
│   ├── finance-metrics/
│   ├── awards/
│   └── shared/
├── docs/
│   ├── product/
│   ├── architecture/
│   ├── design-system/
│   ├── data-sources/
│   ├── data-governance/
│   ├── runbooks/
│   └── assets/
├── infrastructure/
│   ├── docker/
│   ├── database/
│   └── deployment/
├── tests/
├── .github/
│   ├── workflows/
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE/
├── LICENSE
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── DATA_LICENSES.md
├── THIRD_PARTY_NOTICES.md
├── ASSET_REGISTER.md
├── CHANGELOG.md
├── .env.example
└── docker-compose.yml
```

## 41.3. Workflowy GitHub Actions

CI powinno uruchamiać:

- lint i format check;
- TypeScript typecheck;
- unit/integration tests;
- Playwright smoke/E2E na krytycznych ścieżkach;
- build frontendu i workerów;
- migracje na tymczasowej bazie;
- schema validation dla API i importów;
- kontrolę zależności i licencji;
- secret scanning;
- dependency vulnerability scanning;
- dokumentation/link check w zakresie dopuszczalnym;
- testy, że plik logo jest obecny i poprawnie serwowany;
- testy snapshotów wizualnych najważniejszych widoków.

GitHub Actions nie powinno być głównym schedulerem wielogodzinnych, stale działających importów. Długie zadania obsługuje worker w infrastrukturze projektu. Actions może budować, testować, publikować obrazy i uruchamiać bezpieczne, krótkie maintenance workflows.

## 41.4. Branching i review

- `main` — stabilna gałąź.
- `develop` lub krótkotrwałe feature branches — zależnie od tempa pracy.
- PR z opisem zakresu, testami, screenshotem dla zmian UI i migracją dla zmian danych.
- required checks przed merge.
- CODEOWNERS dla obszarów finansów, źródeł i polityki danych.
- tagi wersji i changelog.
- migracje forward-only z planem rollbacku lub kompensacji.

## 41.5. GitHub Issues i roadmapa

Szablony zgłoszeń:

- Bug report.
- Data correction.
- New source proposal.
- New company/game suggestion.
- Feature request.
- Security report (prywatny kanał, nie publiczny issue dla podatności).

Labels np. `area:map`, `area:data-engine`, `area:markets`, `area:awards`, `area:newsroom`, `area:reports`, `area:i18n`, `type:bug`, `type:feature`, `needs-evidence`, `needs-review`, `good-first-issue`.

## 41.6. Dokumentacja repozytorium

README powinien zawierać logo, opis, zrzuty ekranów prawdziwej aplikacji (nie makiety udające gotowy produkt), stack, status projektu, szybki start, wymagane klucze API, zasady danych i licencję. Dokumenty `DATA_LICENSES.md`, `THIRD_PARTY_NOTICES.md` i `ASSET_REGISTER.md` są obowiązkowe ze względu na źródła zewnętrzne i assety.

## 41.7. Sekrety i publiczny charakter projektu

- `.env.example` zawiera wyłącznie nazwy zmiennych i placeholdery.
- Sekrety w GitHub Actions Secrets/Environment lub secret managerze hostingu.
- Nie commitować tokenów IGDB, Steam keys, market-data keys, LLM keys, credentials DB ani danych prywatnych.
- Demo seed ma być syntetyczny lub zbudowany z jawnie dozwolonych danych.
- Publiczne repo nie oznacza publicznego dostępu do prywatnych raportów partnerów.

## 41.8. Kryteria akceptacji

- [ ] Repo jest publiczne i zawiera zatwierdzoną licencję.
- [ ] Logo znajduje się w katalogu brandingu i README.
- [ ] CI wykonuje testy przed merge.
- [ ] Heavy data workers nie zależą od harmonogramów GitHub Actions.
- [ ] Brak sekretów i prywatnych raportów w repo.
- [ ] Dokumentacja umożliwia self-hosting.
- [ ] Assety mają rejestr źródła i uprawnień.

---

# 42. Rozszerzony model danych, API i kryteria akceptacji nowych modułów

## 42.1. Dodatkowe tabele

Oprócz tabel z rozdziału 18 dodać:

| Tabela | Cel | Ważne pola |
|---|---|---|
| `issuers` | Emitenci | legal_name, CIK, LEI, IR URL, jurisdiction |
| `issuer_organization_links` | Relacje studio/firmy do emitenta | relation_type, valid_from/to, source_id |
| `stock_exchanges` | Giełdy | MIC, timezone, country, session_calendar |
| `securities` | Instrumenty | ISIN, ticker alias, share_class, currency |
| `security_listings` | Listing instrumentu | exchange_id, ticker, listed_at, status, delisted_at |
| `market_data_providers` | Źródła notowań | rights, delay, fields, contract status |
| `market_observations` | Punkty notowań | value, currency, observed_at, freshness_state |
| `corporate_actions` | Zdarzenia rynkowe | type, announced_at, effective_at, source_id |
| `regulatory_filings` | Raporty | filing_type, period, published_at, regulator_url |
| `issuer_financial_periods` | Wyniki spółek | metric, value, currency, period, consolidation_scope |
| `award_programs` | Programy nagród | organizer, name, official_url |
| `award_editions` | Edycje | edition_year, eligibility_year, ceremony_at |
| `award_categories` | Kategorie | name, description, category_type |
| `award_entries` | Nominacje i wyniki | status, source_id, result_published_at |
| `award_recipients` | Odbiorcy nagród | recipient_type, entity_id/person_id |
| `award_entry_links` | Powiązania | award_entry_id, recipient_id, role |
| `announcement_candidates` | Kandydaci gier | title, source, confidence, review_status |
| `game_status_history` | Historia statusów | status, event_at, source_id |
| `news_sources` | Feed registry | feed_url, rights, polling_policy, status |
| `news_items` | Metadane publikacji | canonical_url, title, source_date, fingerprint |
| `news_story_clusters` | Grupowanie newsów | cluster_key, event_type, primary_entity |
| `editorial_articles` | Artykuły GIA | slug, title, status, published_at, locale |
| `editorial_revisions` | Historia tekstów | content, editor_id, AI-assisted flag, evidence |
| `monthly_reports` | Raporty | period, cutoff, methodology_version, status |
| `monthly_report_snapshots` | Dane wejściowe | snapshot_id, metric_id, source_id |
| `source_sync_cursors` | Kursory importu | source_id, cursor, last_success_at |
| `source_health_events` | Stan źródeł | event_type, observed_at, detail |
| `outbox_events` | Event delivery | event_type, entity_id, created_at, published_at |
| `brand_assets` | Asset registry | path, checksum, mime_type, source, rights |

## 42.2. ERD rozszerzonych modułów

```mermaid
erDiagram
    ORGANIZATION_UNIT ||--o{ ISSUER_ORGANIZATION_LINK : linked_to
    ISSUER ||--o{ ISSUER_ORGANIZATION_LINK : owns_or_controls
    ISSUER ||--o{ SECURITY : issues
    SECURITY ||--o{ SECURITY_LISTING : listed_as
    STOCK_EXCHANGE ||--o{ SECURITY_LISTING : hosts
    SECURITY ||--o{ MARKET_OBSERVATION : has
    ISSUER ||--o{ REGULATORY_FILING : files
    ISSUER ||--o{ ISSUER_FINANCIAL_PERIOD : reports

    AWARD_PROGRAM ||--o{ AWARD_EDITION : has
    AWARD_EDITION ||--o{ AWARD_CATEGORY : defines
    AWARD_CATEGORY ||--o{ AWARD_ENTRY : contains
    AWARD_ENTRY ||--o{ AWARD_ENTRY_LINK : awards
    AWARD_RECIPIENT ||--o{ AWARD_ENTRY_LINK : receives

    NEWS_SOURCE ||--o{ NEWS_ITEM : publishes
    NEWS_ITEM }o--o{ NEWS_STORY_CLUSTER : grouped_into
    NEWS_STORY_CLUSTER ||--o{ EDITORIAL_ARTICLE : summarized_as
    EDITORIAL_ARTICLE ||--o{ EDITORIAL_REVISION : versioned

    MONTHLY_REPORT ||--o{ MONTHLY_REPORT_SNAPSHOT : built_from
    MONTHLY_REPORT_SNAPSHOT }o--o{ SOURCE_REGISTRY : uses
    GAME ||--o{ ANNOUNCEMENT_CANDIDATE : discovered_as
    ANNOUNCEMENT_CANDIDATE ||--o{ GAME_STATUS_HISTORY : proposes
```

W diagramie pominięto część pól i relacji technicznych. Implementacyjny ERD musi uzupełnić klucze, kardynalności, constraints, indeksy i relacje evidence.

## 42.3. Dodatkowe API

Przykładowe zasoby publiczne:

- `GET /api/v1/markets/issuers`
- `GET /api/v1/issuers/{id}`
- `GET /api/v1/issuers/{id}/securities`
- `GET /api/v1/securities/{id}/observations`
- `GET /api/v1/markets/corporate-actions`
- `GET /api/v1/awards/programs`
- `GET /api/v1/awards/editions/{year}`
- `GET /api/v1/games/{id}/awards`
- `GET /api/v1/companies/{id}/awards`
- `GET /api/v1/announcements`
- `GET /api/v1/news`
- `GET /api/v1/reports/monthly/{year-month}`
- `GET /api/v1/system/freshness`
- `GET /api/v1/system/source-health`

Endpointy administracyjne do review i publikacji wymagają autoryzacji i RBAC. Publiczne API nie zwraca surowych sekretów, prywatnych raportów partnerów ani danych nieobjętych licencją.

## 42.4. Zasady statusów danych

Każdy connector i domena ma niezależne:

- `integration_status`: planned, active, degraded, paused, retired;
- `data_confidence`: verified, high, medium, low, unverified;
- `freshness_state`: live, delayed, latest_available, stale, unavailable, unknown;
- `publication_status`: draft, review, approved, published, retracted;
- `rights_status`: permitted, restricted, attribution_required, no_redistribution, unknown.

Nie łączyć confidence, freshness i publication status w jeden kolor/status. Są to osobne osie.

## 42.5. Dodatkowe kryteria akceptacji

- [ ] Emitent, papier i listing są odrębnymi encjami.- [ ] Awards obsługują gry, firmy, studia, osoby i zespoły.
- [ ] Announcement candidates można zmergować z istniejącą grą bez utraty historii.
- [ ] News items są metadanymi i krótkimi opracowaniami, nie nieuprawnioną kopią artykułów.
- [ ] Miesięczny raport odtwarza się z przypisanego snapshotu i metodologii.
- [ ] UI pokazuje świeżość i źródła.
- [ ] Event delivery nie publikuje danych przed commit.
- [ ] Awaria kanału realtime nie przerywa normalnego odczytu API.

---

# Końcowa decyzja produktowa

GAME INDUSTRY ATLAS ma być profesjonalnym, responsywnym i otwartym dashboardem, który łączy:

1. **Companies** — globalną bazę developerów, wydawców, studiów i ich lokalizacji.
2. **Geography** — mapę, państwa, regiony, miasta i biura.
3. **Games** — encyklopedię gier, platform, premier, franczyz i relacji.
4. **History** — historię produkcji, aktualizacji i wydarzeń branżowych.
5. **Business Analytics** — sprzedaż, przychody, koszty i finanse tylko w zakresie potwierdzonym źródłami.
6. **Data Engine** — automatyczne pobieranie, normalizację, deduplikację i weryfikację.
7. **Stores & Distribution** — katalog sklepów, warunki dystrybucji, prowizje, ceny regionalne, promocje i dostępność gier.
8. **Internationalization** — popularne języki interfejsu, katalog BCP 47, tłumaczenia treści, języki gier i regionalizacja.
9. **Open Source** — publiczny kod, dokumentację, self-hosting i możliwość współtworzenia.
10. **Public Companies & Market Intelligence** — giełdy, tickery, notowania, raporty i kondycję emitentów powiązanych z branżą.
11. **Awards & Recognition** — nagrody, nominacje i zwycięstwa gier, studiów, wydawców oraz twórców w ujęciu rocznym.
12. **Announcements Discovery** — automatyczne wykrywanie zapowiedzi, nowych gier, studiów, premier i zmian statusu produkcji.
13. **Newsroom** — automatycznie zbierane, grupowane i redakcyjnie kontrolowane wiadomości branżowe.
14. **Monthly Industry Reports** — cykliczne raporty o sprzedaży, premierach, nagrodach, finansach, studiach i trendach wraz z metodologią.
15. **Live Data Operations** — kontrolowaną aktualność, kolejki, synchronizację przyrostową, cache, monitoring i odporność na awarie.
16. **Brand Identity** — oficjalne logo przekazane przez właściciela projektu i zasady jego wykorzystania.

> [!important] Zasada nadrzędna
> **Najpierw wiarygodny model danych i dopracowany UX, następnie automatyzacja i skalowanie.** Nie budować rozbudowanego interfejsu opartego na fikcyjnych rekordach ani nie importować masowo danych, zanim nie zostaną ustalone źródła, prawa do ich wykorzystania i reguły weryfikacji.

**Status dokumentu:** rozszerzona specyfikacja v1.4.0 po audycie przedimplementacyjnym. Stanowi zatwierdzaną bazę do przygotowania backlogu, makiet UI, ERD i pierwszego bootstrapu repozytorium. Nie oznacza rozpoczęcia ani ukończenia działającej aplikacji. Dane giełdowe, award archives, API, licencje i feedy muszą być ponownie sprawdzone przed wdrożeniem produkcyjnym.


# 43. Audyt końcowy i decyzje przed rozpoczęciem implementacji

> [!summary] Wynik audytu
> Koncepcja jest spójna jako długoterminowy produkt, ale **nie powinna być wdrażana jednocześnie w całym opisanym zakresie**. Przed kodowaniem należy ustalić granice MVP, kanoniczny model organizacji i studiów, zasady retencji danych, minimalną architekturę workerów i rygorystyczne bramki jakości. Poniższe decyzje są nadrzędne wobec wcześniejszych, bardziej ogólnych propozycji.

## 43.1. Wynik przeglądu

| Obszar | Ocena | Decyzja po audycie |
|---|---|---|
| Wizja produktu | Dobra | Zachować globalny atlas + katalog firm + encyklopedię gier + analitykę |
| Zakres funkcji | Zbyt szeroki na jeden release | Wdrożyć etapami; nie obniżać jakości przez równoległe budowanie wszystkiego |
| UX/UI | Dobry kierunek, brakuje finalnych makiet | Najpierw design system i 5 kluczowych przepływów |
| Organizacje/studia/marki | Wymaga precyzji | Oddzielić podmiot prawny, jednostkę organizacyjną, studio i markę |
| Baza danych | Dobra podstawa, wymaga dowodów per pole | Kanoniczne rekordy + obserwacje źródeł + evidence + historia |
| Automatyzacja | Dobra koncepcja | Idempotentne joby, limity, retry, checkpoint, review queue |
| Dane „na żywo” | Ryzyko zbyt szerokiej obietnicy | Live tylko tam, gdzie źródło i licencja faktycznie to umożliwiają |
| AI | Dobre zastosowania | AI proponuje i redaguje; nie jest źródłem faktów ani autonomicznym administratorem |
| Newsroom | Wymaga ograniczenia autopublikacji | Automatycznie publikować tylko zweryfikowane, szablonowe karty zdarzeń; artykuły po redakcji |
| Finanse i giełdy | Wysokie ryzyko prawne i jakościowe | Brak realtime/redistribution bez licencji; raporty emitentów oddzielnie od wyników gry |
| Nagrody | Dobry zakres | Edycja, rok kwalifikacji, kategoria, status i odbiorca są obowiązkowe |
| Open source | Dobry zamiar, wymaga rozdziału praw | Licencja kodu, licencje danych i licencja logo są osobne |
| Wydajność | Dobre cele, brak testów pomiarowych | Nie deklarować osiągnięcia celów przed testami z reprezentatywnymi danymi |
| GitHub/CI | Dobry plan | Feature branch/PR, wymagane checks; main bez bezpośredniego push poza kontrolowanym bootstrapem |

## 43.2. Ostateczny zakres MVP

MVP ma dowieźć **działający, dobrze wyglądający i wiarygodny rdzeń**, a nie pozornie kompletny portal z niezweryfikowanymi danymi.

### Must-have

1. Dashboard Black / White / Red z responsywnym sidebarem i global search.
2. Interaktywna mapa MapLibre z klastrami, filtrowaniem kraju/miasta/roli i alternatywną listą wyników.
3. Wspólny katalog firm, z osobnymi widokami Developers i Publishers.
4. Model oddzielający legal company od studio/brand/division i wiele lokalizacji.
5. Country Explorer oraz podstawowy City Explorer.
6. Games Library z profilem gry, platformami, datami wydań i potwierdzonymi creditami firm.
7. Pierwsze konektory: IGDB oraz wybrane oficjalne źródła; bez obietnicy kompletności całego Internetu.
8. Rejestr źródeł, evidence per field, freshness, historia importu i review queue.
9. Panel administracyjny dla zatwierdzania konfliktów i zgłoszeń.
10. Język `en` i `pl`; architektura BCP 47 gotowa na kolejne locale.
11. Publiczne repozytorium, dokumentacja, logo (po ustaleniu praw), kontenery i działające CI.

### Should-have po stabilizacji MVP

- Upcoming Releases i wykrywanie zapowiedzi z kontrolowanych źródeł;
- Game Updates i globalny feed;
- Awards & Recognition;
- podstawowa historia powstawania firm i gier;
- Studio Network;
- Store Explorer i publicznie potwierdzone listingi;
- podstawowe Industry Overview oparte na kompletności własnej bazy.

### Later / wymaga osobnego gate'u

- ceny i historia cen w wielu regionach;
- prowizje sklepów i symulatory payout;
- finanse gier i budżety produkcyjne;
- spółki giełdowe i dane rynkowe;
- automatyczny newsroom i miesięczne raporty;
- dodatkowe języki UI poza en/pl;
- AI search, rozbudowane streszczenia i zaawansowane rekomendacje;
- publiczne API i integracje społecznościowe.

Nie usuwa to tych funkcji z wizji produktu. Oznacza, że najpierw powstaje fundament i dopiero po jego weryfikacji dokładane są moduły o wysokich kosztach, ryzyku licencyjnym lub trudnych danych.

## 43.3. Kanoniczny model organizacji

Wcześniejszy model `companies` jest dobrym początkiem, ale nie wystarczy do odwzorowania grup kapitałowych i studiów będących jednostkami wewnętrznymi. Przyjąć następujące rozróżnienie:

- `legal_entities` / `companies` — podmioty prawne lub organizacje;
- `organization_units` — studia, oddziały, dywizje, zespoły i marki, które nie zawsze są odrębnymi spółkami;
- `organization_relations` — parent, subsidiary, division_of, brand_of, acquired_by, merged_into, successor_of;
- `company_roles` — deklarowane role organizacji w katalogu (np. developer/publisher), z dowodem;
- `game_credits` — konkretna rola przy konkretnej grze/wydaniu, np. developer, publisher, porting, support;
- `locations` — lokalizacja powiązana z podmiotem lub jednostką, z określoną precyzją i okresem obowiązywania.

Jedna organizacja może mieć wiele jednostek, a jednostka może występować przy wielu grach. Nie wolno tworzyć fikcyjnej spółki prawnej dla każdego studia/brandu. W widoku użytkownika można pokazywać studio jako osobny profil, ale musi być jawne, czy jest spółką, marką, oddziałem czy jednostką grupy.

**Reguły implementacyjne:**

1. `organization_units` jest podstawą publicznego katalogu studiów i marek; `legal_entities` opisuje osobowość prawną.
2. `organization_unit_legal_links` i `organization_relations` przechowują relacje z okresem `valid_from/valid_to`, typem relacji, źródłem i statusem weryfikacji.
3. `game_credits` wskazuje jednostkę organizacyjną oraz rolę przy grze/wydaniu; nie wnioskuje się roli tylko z relacji właścicielskiej.
4. `locations` opisuje fizyczne miejsce, a link tables określają, kto i kiedy z niego korzysta. Jeden budynek może mieścić wiele studiów.
5. Widok `Companies` może łączyć jednostki i podmioty prawne, ale UI musi wyraźnie oznaczać rodzaj profilu.
6. Importer tworzy najpierw kandydata organizacji. Kanoniczny rekord powstaje po rozstrzygnięciu typu podmiotu i deduplikacji.
7. API może zachować ścieżki `/companies`, ale zwracane DTO muszą zawierać `entity_kind`, `legal_entity_id` (jeśli znany) i `organization_unit_id` (jeśli dotyczy).

**Reguły implementacyjne:**

1. `organization_units` jest podstawą publicznego katalogu studiów i marek; `legal_entities` opisuje osobowość prawną.
2. `organization_unit_legal_links` i `organization_relations` przechowują relacje z okresem `valid_from/valid_to`, typem relacji, źródłem i statusem weryfikacji.
3. `game_credits` wskazuje jednostkę organizacyjną oraz rolę przy grze/wydaniu; nie wnioskuje się roli tylko z relacji właścicielskiej.
4. `locations` opisuje fizyczne miejsce, a link tables określają, kto i kiedy z niego korzysta. Jeden budynek może mieścić wiele studiów.
5. Widok `Companies` może łączyć jednostki i podmioty prawne, ale UI musi wyraźnie oznaczać rodzaj profilu.
6. Importer tworzy najpierw kandydata organizacji. Kanoniczny rekord powstaje po rozstrzygnięciu typu podmiotu i deduplikacji.
7. API może zachować ścieżki `/companies`, ale zwracane DTO muszą zawierać `entity_kind`, `legal_entity_id` (jeśli znany) i `organization_unit_id` (jeśli dotyczy).

**Reguły implementacyjne:**

1. `organization_units` jest podstawą publicznego katalogu studiów i marek; `legal_entities` opisuje osobowość prawną.
2. `organization_unit_legal_links` i `organization_relations` przechowują relacje z okresem `valid_from/valid_to`, typem relacji, źródłem i statusem weryfikacji.
3. `game_credits` wskazuje jednostkę organizacyjną oraz rolę przy grze/wydaniu; nie wnioskuje się roli tylko z relacji właścicielskiej.
4. `locations` opisuje fizyczne miejsce, a link tables określają, kto i kiedy z niego korzysta. Jeden budynek może mieścić wiele studiów.
5. Widok `Companies` może łączyć jednostki i podmioty prawne, ale UI musi wyraźnie oznaczać rodzaj profilu.
6. Importer tworzy najpierw kandydata organizacji. Kanoniczny rekord powstaje po rozstrzygnięciu typu podmiotu i deduplikacji.
7. API może zachować ścieżki `/companies`, ale zwracane DTO muszą zawierać `entity_kind`, `legal_entity_id` (jeśli znany) i `organization_unit_id` (jeśli dotyczy).

## 43.4. Ostateczna architektura aplikacji

**MVP: modularny monolit + osobny proces workerów.** Nie tworzyć mikroserwisów dla mapy, firm, gier, nagród i finansów.

```text
apps/
  web/       # Next.js App Router, UI, server components, route handlers /api/v1
  worker/    # Graphile Worker, collectory, harmonogramy i przetwarzanie
packages/
  ui/        # wspólne komponenty i design tokens
  database/  # schema, migrations, queries, typed data access
  contracts/ # Zod schemas, DTO i API contracts
  data/      # source registry, evidence, normalization, entity resolution
  shared/    # typy i utilsy bez zależności od UI
infrastructure/
  docker/
  database/
docs/
  product/
  architecture/
  data-governance/
  runbooks/
```

Route handlers w `apps/web` wystarczą w MVP. `apps/api` jako osobny deploy jest odłożony do momentu, w którym niezależne skalowanie, niezależny cykl wydań lub konsumenci zewnętrzni uzasadnią dodatkową usługę.

**Runtime:** Node.js 22.18+ (zgodnie z wymaganiami aktualnego Graphile Worker), PostgreSQL 16+ lub inny nadal wspierany major po sprawdzeniu kompatybilności PostGIS. Wersje przypinać dokładnie w lockfile i obrazach. CI ma odrzucać różnicę między deklaracją runtime a konfiguracją projektu.

## 43.5. Finalny przepływ danych i retencja

Przyjąć cztery warstwy:

1. **Source Registry** — kto jest dostawcą, co można pobierać, jak często, jak przechowywać, wyświetlać i eksportować.
2. **Observations** — co zaobserwowano, kiedy, z jakim external ID i z jakim statusem licencyjnym. Surowy payload tylko, jeśli dozwolony.
3. **Canonical Records + Field Evidence** — zatwierdzone wartości wraz z dowodem dla każdego pola i regułą konfliktu.
4. **Read Models / Search / Aggregates** — zoptymalizowane dane do mapy, tabel, profili i wykresów; można je przebudować z kanonicznej bazy.

Każde pole ważne dla użytkownika (nazwa, rola, lokalizacja, data premiery, nagroda, cena, prowizja, liczba kopii, przychód, ticker, cena akcji) musi mieć co najmniej: source, observed_at, status weryfikacji i zakres obowiązywania/okres. Dla źródeł, które zabraniają przechowywania pełnego payloadu, zapisywać tylko dozwolony minimalny zestaw, URL, identyfikator i hash.

Nie traktować `updated_at` jako daty prawdziwego wydarzenia. Rozdzielać `event_at`, `source_published_at`, `observed_at`, `ingested_at`, `verified_at` oraz `valid_from/valid_to`.

## 43.6. Finalne zasady metryk finansowych i sklepowych

Każda metryka ma:

- code i definicję;
- numeric value / range / not_disclosed;
- unit i currency;
- period_start / period_end;
- geography / platform / channel, jeśli dotyczy;
- gross/net basis i consolidation scope;
- actual / calculated / estimated;
- methodology_version;
- source/evidence;
- observed_at i freshness;
- rights_status.

`units_sold`, `units_shipped`, `owners_estimate`, `downloads`, `active_users`, `gross_revenue`, `net_revenue`, `profit` i `loss` są odrębnymi metrykami. Nie przeliczać sprzedaży na przychód z ceny katalogowej bez modelu rabatów, podatków, zwrotów, prowizji i podziału przychodów.

Prowizje sklepów są wersjonowanymi warunkami umownymi, zależnymi od podstawy naliczania, progu, okresu, typu produktu i warunków kwalifikacji. Jeśli publiczna stawka nie jest potwierdzona, zapisać `negotiated_not_public` lub `not_disclosed`; nigdy nie zakładać standardowej prowizji dla całego sklepu.

Notowania giełdowe wymagają oddzielnej encji instrumentu/listingu i legalnego prawa do wyświetlania. SEC EDGAR jest źródłem filings/XBRL dla podmiotów raportujących do SEC, a nie globalnym feedem cen akcji. Realtime/delayed/EOD muszą być wyświetlane dokładnie według warunków dostawcy. Nie uruchamiać płatnego feedu ani redistribucji bez umowy.

## 43.7. Finalne zasady zapowiedzi, awardów i newsroomu

- Wykrycie nowej gry tworzy `announcement_candidate`, a nie od razu opublikowany rekord.
- Źródłem podstawowym jest oficjalne ogłoszenie studia/wydawcy/platformy/wydarzenia; katalog Steam może pomóc wykryć nową aplikację, ale nie zastępuje źródła zapowiedzi.
- Deduplikacja używa external IDs, nazw, studia, daty, platform i URL; nie łączyć automatycznie niejednoznacznych kandydatów.
- Data premiery przechowuje precyzję (day/month/year/quarter/window/TBA) i historię zmian.
- Awards zawsze wiąże z programem, edition, eligibility year, kategorią, statusem nominee/winner i odbiorcą dokładnie zgodnym z komunikatem organizatora.
- Newsroom przechowuje metadane źródła i oryginalnie napisane krótkie opracowanie. Nie kopiuje pełnych artykułów ani grafik bez praw.
- Autorskie teksty AI wymagają review człowieka. Auto-publish ogranicza się do krótkich, strukturalnych kart wydarzeń z jednoznacznym źródłem.
- Miesięczny raport jest budowany z niezmiennego snapshotu danych i wersji metodologii; po korekcie powstaje nowa wersja, a nie nadpisanie historii.

## 43.8. AI — bezpieczny zakres

AI może klasyfikować, wyciągać kandydatów faktów, proponować dopasowania, tłumaczyć i pisać drafty. Nie jest źródłem danych i nie ma uprawnień do samodzielnej zmiany reguł systemu.

Wymagane zabezpieczenia:

- treści zewnętrzne są niezaufanym wejściem i nie mogą zmieniać instrukcji systemowych;
- LLM nie otrzymuje sekretów, tokenów, pełnych danych dostawców ani swobodnych narzędzi wykonawczych;
- ekstrakcja zwraca JSON zgodny z wersjonowanym schematem, field-level evidence i source IDs;
- wynik jest walidowany deterministycznie i sprawdzany przez reguły biznesowe;
- brak dowodu, konflikt lub high-impact fact kieruje rekord do review;
- wszystkie prompty, modele, koszty, statusy i korekty są wersjonowane/logowane bez niepotrzebnych danych osobowych;
- system musi działać w trybie bez AI i nie może zależeć od dostępności jednego dostawcy modelu.

## 43.9. Aktualność i „live” — realistyczna definicja

„Aktualne dane” oznaczają: ostatnią dozwoloną obserwację źródła, jasny timestamp i status świeżości. Nie oznaczają, że każdy profil i każda wartość odświeża się natychmiast. Każda domena danych musi mieć jawny SLA świeżości (np. `target_freshness`, `max_staleness`, `refresh_policy`) oraz ownera konektora. Dashboard pokazuje `as_of`, `last_checked_at` i stan źródła; brak świeżego odczytu nie może usuwać ostatniej poprawnej wartości.

- aktualizacje źródłowe działają według limitu i licencji;
- worker zapisuje zatwierdzoną zmianę oraz event w tej samej transakcji (outbox);
- SSE informuje otwarte dashboardy po commicie; nie jest to źródło danych ani mechanizm pobierania;
- TanStack Query odświeża tylko powiązane dane;
- polling stanowi fallback po utracie SSE;
- cache może pokazywać ostatnie poprawne dane, ale zawsze z `as_of`/`last_checked_at`;
- awaria źródła nie usuwa ostatniego poprawnego rekordu;
- nie używać słowa `Live`, gdy dane są delayed, EOD lub latest_available.

## 43.10. Wydajność i kontrola obciążenia

- Mapa odpytuje dane po bounding box i poziomie zoom, nie pobiera globalnego GeoJSON.
- Klastry i agregaty liczyć w kontrolowanym read modelu/tiles, a nie przez setki tysięcy markerów w przeglądarce.
- Długie listy i tabele są cursor-paginated i wirtualizowane.
- Zewnętrzne źródła mają limity globalne i per credential.
- Worker ma bounded concurrency, batch limits, backoff, jitter, circuit breaker i dead-letter queue.
- Ciężkie agregaty, monthly reports i backfills działają poza requestem użytkownika.
- Cache jest invalidowany po zmianie konkretnego rekordu/obszaru, nie globalnie przy każdym imporcie.
- Performance budgets są weryfikowane na zbiorze testowym zbliżonym do oczekiwanej skali; nie deklarować wyników bez pomiarów.

## 43.11. Open source, branding i prawa

- Licencja kodu aplikacji: AGPL-3.0 po końcowym potwierdzeniu decyzji przez właściciela projektu.
- Każde źródło danych ma własny rights status: store, display, aggregate, export, retention, attribution.
- Kod skopiowany/adaptowany z MIT/BSD zachowuje wymagane copyright i licencje; nie kopiować repozytorium startera w całości bez przeglądu jego komponentów i assetów.
- Logo przekazane przez właściciela jest plikiem projektu, ale jego licencja jest osobna od kodu. Przed publikacją repozytorium potwierdzić, czy wolno je redystrybuować publicznie i na jakich warunkach.
- Obrazy gier, logotypy firm, screeny i trailery nie stają się open source przez umieszczenie w repozytorium. Przechowywać tylko assety o dozwolonych prawach; w pozostałych przypadkach korzystać z bezpiecznego linkowania/metadata zgodnie z warunkami.
- W publicznym README używać prawdziwych screenshotów aplikacji dopiero po powstaniu UI; koncepcje/mockupy oznaczać jako koncepcje.

## 43.12. GitHub — bramki jakości przed każdym push

1. Praca na osobnej gałęzi feature/fix.
2. Format i lint.
3. TypeScript typecheck.
4. Testy jednostkowe i integracyjne.
5. Testy schematów/migracji na testowej bazie.
6. Build web i worker.
7. Smoke/E2E na krytycznych przepływach.
8. Skan sekretów, zależności i licencji.
9. Walidacja dokumentacji, linków i obecności assetów.
10. Review diff — brak zmian niezwiązanych z zadaniem.
11. Push gałęzi i utworzenie PR.
12. Merge dopiero po wszystkich wymaganych status checks.

Nie wykonywać bezpośredniego push na `main` w codziennej pracy. Wyjątkiem jest inicjalny bootstrap pustego repozytorium, ale i on musi przejść lokalne checks przed uploadem. Sekrety i niepubliczne dane nigdy nie mogą być dodane do commita.

## 43.13. Krytyczne nieznane przed uruchomieniem produkcyjnym

| Temat | Co trzeba potwierdzić | Blokuje MVP? |
|---|---|---|
| IGDB | Aktualne warunki dla planowanego modelu projektu, atrybucja, dostęp/partnerstwo | Nie, można zacząć od zgodnego connectora demonstracyjnego i ograniczonego użycia |
| Map tiles | Dostawca, koszt, SLA, licencja i attribution | Tak dla publicznej produkcji; nie dla lokalnego demo |
| Logo | Zgoda na publiczną redystrybucję i licencja assetu | Tak dla publicznego repo; nie dla lokalnego prototypu |
| Okładki/logotypy gier | Prawa do hostingu/redistribution lub model hotlink/metadata | Tak dla masowego hostingu assetów |
| Market data | Dostawca i prawo do redystrybucji realtime/delayed/EOD | Tak dla publicznego live feedu; nie dla reszty produktu |
| Sales metrics | Źródła i definicje metric | Nie; można wyświetlić `not_disclosed` |
| Store fees | Aktualne warunki i dokładna podstawa naliczania | Nie; można pokazać `not_public` |
| Automated newsroom | Redaktor/zasady publikacji/odpowiedzialność | Tak dla publicznego newsroomu, nie dla wewnętrznych draftów |
| Hosting | Budżet, region, backup i monitoring | Tak dla produkcji, nie dla lokalnego developmentu |

## 43.14. Decyzja startowa — kolejność pierwszych prac

**Sprint 0 — repo i kontrola jakości**
- [ ] Utworzyć puste publiczne repozytorium `game-industry-atlas` na koncie właściciela.
- [ ] Dodać logo i rejestr assetów po potwierdzeniu licencji.
- [ ] Dodać dokumentację PRD i audytu.
- [ ] Dodać `AGENTS.md`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, licencje i szablony issue/PR.
- [ ] Dodać CI dla walidacji dokumentów i później CI aplikacji.

**Sprint 1 — design & shell**
- [ ] Zbudować design tokens Black/White/Red.
- [ ] Zintegrować zatwierdzony dashboard starter z zachowaniem notices/licencji.
- [ ] Utworzyć sidebar, topbar, global search shell i responsywny layout.
- [ ] Dodać prawdziwe logo.
- [ ] Zrobić visual review desktop/tablet/mobile.

**Sprint 2 — database foundation**
- [ ] Zatwierdzić ERD dla organization/company/unit/location/game/release/source/evidence.
- [ ] Utworzyć migracje i indeksy.
- [ ] Dodać syntetyczne seed data.
- [ ] Testować integralność FK i constraints.

**Sprint 3 — first vertical slice**
- [ ] Zaimportować ograniczony, zgodny z licencją zestaw firm/gier.
- [ ] Otworzyć profil firmy z powiązanymi grami i lokalizacjami.
- [ ] Otworzyć profil gry z developerem i publisherem.
- [ ] Pokazać te same rekordy w katalogu i na mapie.
- [ ] Dodać source/evidence i freshness.

Dopiero po ukończeniu pionowego przepływu `game ↔ company ↔ location ↔ source` rozszerzać liczbę konektorów i modułów.

## 43.15. Kryterium gotowości do publicznego MVP

- [ ] Mapa, katalog firm, country view i biblioteka gier działają na tej samej bazie.
- [ ] Każdy publiczny fakt ma source/evidence albo jest jasno oznaczony jako unknown/not disclosed.
- [ ] Import nie tworzy duplikatów po ponownym uruchomieniu.
- [ ] Awaria źródła nie powoduje utraty ostatniej poprawnej wartości.
- [ ] Mapa i listy pozostają użyteczne dla dużych zbiorów.
- [ ] En/pl są kompletne w widokach MVP.
- [ ] CI jest wymagane przed merge.
- [ ] Licencje danych, bibliotek i assetów są opisane.
- [ ] Backup i restore są przetestowane.
- [ ] Nie ma sekretów ani nieuprawnionych assetów w repo.

> [!important] Decyzja nadrzędna
> **Nie uruchamiać pełnego importu globalnego ani automatycznego newsroomu przed zakończeniem Sprint 0–3.** Najpierw trzeba udowodnić poprawność jednego pełnego przepływu danych, jego praw, źródeł, UI, testów i odtwarzania błędów.


## 43.16. Dodatkowe bramki wydawnicze i operacyjne

- **Notowania giełdowe:** dane realtime, delayed i EOD są osobnymi produktami; przed publikacją należy potwierdzić prawo do publicznego wyświetlania, przechowywania i redistribucji. W MVP można pokazać issuer profile i link do oficjalnych danych bez hostowania feedu cenowego.
- **Nagrody:** nagroda jest przypisywana do dokładnej edycji, ceremonii, roku kwalifikacji, kategorii i odbiorcy. Nominacja nie może być automatycznie podniesiona do zwycięstwa.
- **Newsroom:** pipeline publikuje z automatu wyłącznie krótkie, faktograficzne karty zdarzeń ze źródłem pierwotnym. Artykuły, komentarze i raporty narracyjne wymagają redakcyjnej akceptacji. Nie kopiować leadów ani treści artykułów źródłowych.
- **Zapowiedzi:** katalog Steam i listingi platform są sygnałem odkrycia, nie samodzielnym dowodem zapowiedzi. Kandydat wymaga oficjalnego komunikatu lub innego uznanego źródła pierwotnego.
- **Dane sprzedażowe:** liczby ze SteamSpy/third-party estimates są estymacjami zakresowymi, nie potwierdzoną sprzedażą. `owners_estimate`, `units_sold`, `units_shipped`, `downloads` i `active_users` pozostają osobnymi metrykami.
- **AI:** treści zewnętrzne są niezaufanym wejściem. Model nie może wykonywać instrukcji znalezionych w stronach, uruchamiać skryptów, pobierać sekretów ani publikować bez reguł deterministycznych. Każdy claim ma evidence URL i excerpt/locator dozwolony prawem.
- **Public repo:** logo użytkownika jest przechowywane jako asset przekazany przez właściciela, ale przed publicznym udostępnieniem trzeba potwierdzić prawo do jego redystrybucji. Kod, dane, grafiki i logo mają odrębne licencje.
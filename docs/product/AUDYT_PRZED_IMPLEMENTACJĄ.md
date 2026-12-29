---
title: "GAME INDUSTRY ATLAS — audyt przed implementacją"
aliases:
  - GIA Architecture Audit
  - Audyt GIA
tags:
  - game-industry-atlas
  - audit
  - architecture
status: "decyzje przyjęte dla bootstrapu"
version: "1.4.0"
created: 2026-12-29
updated: 2026-12-29
language: pl-PL
---

# Audyt przed implementacją — GAME INDUSTRY ATLAS

## 1. Wynik audytu

Koncepcja jest wartościowa i spójna jako długoterminowa platforma, ale zbyt szeroka, aby wdrażać wszystkie moduły równolegle. Przyjęto etapowanie: najpierw repozytorium, design system, model organizacji/danych i jeden działający przepływ `game ↔ organization ↔ location ↔ source evidence`; dopiero później rozszerzanie integracji, analiz i newsroomu.

## 2. Najważniejsze poprawki architektoniczne

| Obszar | Ryzyko w pierwotnym planie | Decyzja po audycie |
|---|---|---|
| Firmy / studia / marki | Traktowanie studia jak osobnej spółki może tworzyć fikcyjne byty | Oddzielić `legal_entities` od `organization_units`; relacje przez jawne linki i okresy obowiązywania |
| Lokalizacje | Jedna lokalizacja przypięta do jednej firmy nie odwzoruje współdzielonych budynków | Niezależna tabela `locations` i relacyjne tabele przypisań |
| API | Ryzyko przedwczesnego dzielenia na usługi | Modularny monolit `apps/web` + niezależny proces `apps/worker` |
| Dane zewnętrzne | Nie wszystkie źródła pozwalają przechowywać surowe payloady | Retencja raw payload wyłącznie, gdy pozwalają warunki źródła |
| „Live” | Nie każde źródło oferuje realtime | Każdy rekord ma `as_of`, `last_checked_at`, freshness state i politykę odświeżania |
| AI | Zewnętrzny tekst może zawierać prompt injection i fałszywe informacje | AI generuje kandydatów/drafty; walidacja deterministyczna i review |
| Sprzedaż i finanse | Ryzyko utożsamiania owners estimate ze sprzedażą lub revenue z profit | Rozdzielne typy metryk, okresy, zakresy, metodologia i evidence |
| Notowania | Dane realtime i ich redistribucja mogą wymagać licencji | Market data provider i prawa do display/redistribute są bramką uruchomienia |
| Newsroom | Automatyczne artykuły mogą powielać cudze treści lub halucynować | Auto-publish tylko krótkie, źródłowe karty zdarzeń; artykuły i raporty po review |
| Logo i media | Licencja kodu nie obejmuje logotypów/okładek | Osobny asset register i rights gate przed publicznym hostingiem |
| Worker jobs | Retry może powtórzyć efekt | At-least-once + idempotency keys, unique constraints i transakcje |

## 3. Ostateczne MVP

### Must-have

1. Profesjonalny dashboard Black / White / Red i responsywny layout.
2. Explore Map z klastrami, filtrowaniem, panelem miasta i synchronizacją z katalogiem.
3. Developers i Publishers jako osobne widoki jednej kanonicznej bazy organizacji.
4. Rozdzielenie podmiotu prawnego, studia, marki, dywizji i oddziału.
5. Country Explorer i podstawowy City Explorer.
6. Games Library z profilami, platformami, wydaniami i creditami.
7. Pierwszy, ograniczony connector danych zgodny z warunkami źródła.
8. Source registry, field evidence, freshness, import history i review queue.
9. Prosty panel administracyjny do rozstrzygania niejednoznacznych rekordów.
10. Języki en/pl z architekturą BCP 47.
11. Repozytorium, dokumentacja, licencje, logo rights register i CI.

### Późniejsze wydania

- Game Updates, release calendar i announcement discovery.
- Awards & Recognition.
- Development Timeline i company history.
- Stores & Distribution, porównanie cen i fee schedules.
- Financial Analytics i issuer/stock market data.
- Newsroom i miesięczne raporty.
- Pozostałe języki UI, RTL i regionalizacja.
- AI-assisted search i zaawansowane rekomendacje.

Nie oznacza to rezygnacji z funkcji. Każdy moduł ma zostać dodany po spełnieniu zależności danych, praw, testów i zasobów.

## 4. Finalny model organizacji

- `legal_entities`: formalne podmioty prawne.
- `organization_units`: studia, publisher labels, marki, dywizje, oddziały i zespoły.
- `organization_unit_legal_links`: relacja jednostki do podmiotu prawnego z datami obowiązywania.
- `organization_unit_roles`: role developer/publisher i inne role, z dowodem.
- `organization_relations`: parent, subsidiary, brand_of, division_of, acquired_by, merged_into itd.
- `game_credits`: konkretna rola jednostki przy grze lub wydaniu.
- `locations`: fizyczny budynek/adres jako niezależny rekord.
- `organization_location_links`: relacja jednostki z lokalizacją, rolą i okresem.

`Companies` w interfejsie może być widokiem agregującym, ale nie zastępuje modelu kanonicznego.

## 5. Dane, aktualność i automatyzacja

- Każde źródło ma właściciela konektora, licencję, limity, częstotliwość, retencję i dozwolone operacje.
- Każde ważne pole ma source evidence, status weryfikacji, observed_at, published_at (jeśli dostępne) i okres obowiązywania.
- Raw payload przechowujemy tylko, gdy wolno. W przeciwnym razie minimum dozwolonych pól, external ID, URL i timestamps.
- Konektory synchronizują przyrostowo; kursory i checkpoints umożliwiają wznowienie.
- Worker ma bounded concurrency, rate limits, exponential backoff + jitter, circuit breaker, dead-letter queue i idempotency.
- Awaria źródła nie usuwa ostatniej poprawnej wartości.
- SSE/outbox odświeża tylko powiązane widoki po zatwierdzonym commicie. Polling jest fallbackiem.
- Status `live` jest dozwolony wyłącznie, gdy źródło i warunki umowy pozwalają na realtime.

## 6. AI i redakcja

AI nie jest źródłem prawdy. Może klasyfikować rekordy, wyciągać kandydatów pól, sugerować deduplikację, tłumaczyć i przygotowywać drafty. Treści pobrane z Internetu są niezaufane; model nie dostaje sekretów ani swobodnych narzędzi wykonawczych. Wynik musi mieć schemat, evidence i deterministyczną walidację. Ambiguity/high-impact facts trafiają do człowieka. Artykuły narracyjne i raporty miesięczne wymagają redakcyjnej akceptacji.

## 7. GitHub i kontrola jakości

Przed każdym push/PR należy uruchomić wszystkie odpowiednie testy. Do czasu powstania aplikacji ten pakiet sprawdza dokumentację, pliki i assety. Gdy pojawi się kod, CI musi dodatkowo uruchamiać lint, typecheck, testy, migracje na disposable DB, build web/worker, E2E, secret scan, dependency/licence audit i sprawdzenie diffu.

Codzienna praca odbywa się na feature branch i przez PR. Nie wrzucać niezweryfikowanych zmian bezpośrednio na `main`.

## 8. Faktycznie zweryfikowane wymagania źródeł (stan sprawdzenia: 2026-12-29)

- Steam: nowy katalog aplikacji powinien korzystać z `IStoreService/GetAppList`; starszy `ISteamApps/GetAppList` jest oznaczony jako deprecated. Lista katalogowa jest sygnałem odkrycia, nie dowodem oficjalnej zapowiedzi.
- IGDB: należy zachować wymaganą atrybucję oraz sprawdzić aktualne warunki komercyjne/partnerstwo przed wdrożeniem produkcyjnym.
- Steamworks: raporty sprzedażowe partnera nie są publiczną globalną bazą sprzedaży.
- SEC EDGAR: raporty i dane XBRL są źródłem informacji o emitentach składających dokumenty do SEC; nie jest to globalny real-time market feed.
- OpenStreetMap: publiczne usługi kafelków/Nominatim mają ograniczenia użycia; do publicznej, skalowanej mapy należy wybrać odpowiednie źródło tiles/geocoding albo hostować infrastrukturę zgodnie z licencją.
- Graphile Worker: aktualna dokumentacja wymaga Node 22.18+; joby działają co najmniej raz, więc efekty muszą być idempotentne.

## 9. Brakujące decyzje przed produkcją

| Decyzja | Wymaganie |
|---|---|
| Publiczny dostawca map tiles | Potwierdzić koszt, SLA, licencję, attribution i skalę |
| Logo | Potwierdzić prawo do publicznej redystrybucji |
| Okładki/logotypy gier | Ustalić prawa do hostowania lub użyć link-out/metadata |
| Market data | Wybrać dostawcę z prawem do display i redistribution |
| IGDB | Sprawdzić warunki bieżącego użycia i atrybucję |
| Newsroom | Zdefiniować redaktora/akceptację i odpowiedzialność |
| Hosting | Wybrać region, koszt, backup, monitoring i restore test |
| Store fees | Zachować `not_disclosed`, jeśli nie ma potwierdzonej publicznej stawki |

## 10. Wniosek

Projekt jest gotowy do **bootstrapu repozytorium i rozpoczęcia Sprintu 0**, ale nie do masowego importu, automatycznego publikowania artykułów ani udostępniania realtime notowań. Najpierw należy przejść od specyfikacji do przetestowanego repozytorium, design systemu i jednego kompletnego przepływu danych.
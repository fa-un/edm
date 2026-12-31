# Exact source-statement handoff: canonical HTML files 11–20

Read-only audit handoff for the second ten student-facing HTML files in `ontology/source_corpus_manifest.json`, reviewed through EOF. The locators below use the exact heading/anchor plus source paragraph lead-in or labeled table row; paraphrases are not quotations. Named-method status is independent of the course assertion code.

> Historical handoff, superseded for the current corpus by `html-11-20.md`. Its 119-row count includes 20-R03 from source revision `5995cbca54cee800d30de6629e7183d514ee8689` (2026-12-03). That section is absent from the current source, so the current audit records 20-R03 as unresolved and excluded; use the current audit's 118 eligible relation count for present-scope work.

## Unit, evidence, source, audience, and modality rules

- One relation row = one explicit source statement at one locator: one paragraph, one labeled table row, or one diagram arrow. Split distinct independently assertable predicates; do not infer pairwise relations from enumerations or synthetic values.
- Include only reusable ontology-relevant domain relations (e.g. reference/mapping, assignment, containment, plan-to-record/event, data provenance, measured-by/dependency). A product function is tracked separately from domain relations.
- `D/C/I/H` = direct/conditional/inference/hypothesis as stated or implied by this course source. It is not independent truth. Source tags: `course` = course-only assertion; `1C` = product/feature citation; `ASCM`, `CIPS`, `HBS`, `Wiley` = cited external material. Unless stated otherwise, audience is student-facing. Modality tags: `model`, `plan`, `forecast`, `record`, `report`, `event`, or `example`; a status/report is not evidence of a physical event.
- Four-way named-source status: **1** verified against independent authoritative primary/owner source; **2** secondary source only; **3** exact method verifiable but primary unavailable/gated; **4** mention does not define a distinct verifiable method. A course exercise or product workflow confirms only what the course/product says, not external validity.

## Reconciled counts and supersession

| File | Named candidates | Relation rows |
|---|---:|---:|
| 11 `topic4_sales_purchasing_lecture.html` | 9 | 40 |
| 12 `topic4_sales_purchasing_practicum.html` | 0 | 8 |
| 13 `topic4_purchasing_practicum.html` | 0 | 7 |
| 14 `topic4_logistics_lecture.html` | 3 | 18 |
| 15 `topic4_logistics_practicum.html` | 0 | 7 |
| 16 `topic5_finance_lecture.html` | 0 | 4 |
| 17 `topic5_finance_practicum.html` | 0 | 4 |
| 18 `topic6_data_lecture.html` | 0 | 6 |
| 19 `topic6_data_practicum.html` | 0 | 6 |
| 20 `topic4_warehouse_practicum.html` | 1 | 19 |
| **Total** | **13** | **119** |

This statement-level inventory supersedes the earlier bundled **14 named / 59 relation** register in `html-11-20.md`. The prior register used broader bundles and counted one mixed supplier-evaluation practice as a named method; it is retained as history, not as the current count. Current relation rows follow the source-statement grain above; this is not a new independent validation of external claims.

## Named candidates and four-way verification status

| File / candidate | Status | Source/version/access rationale |
|---|---|---|
| 11 — Coase, firm/coordination concept | **1** | Original Coase 1937 Wiley text is independently available; distinguish this from a later Nobel lecture. [Wiley original](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1468-0335.1937.tb00002.x) |
| 11 — Porter value-chain analysis | **2** | Course links an HBS explainer; it is secondary to Porter's work. Do not treat it as a 1C module taxonomy. [HBS overview](https://www.isc.hbs.edu/strategy/business-strategy/Pages/the-value-chain.aspx) |
| 11 — SCOR | **1** | ASCM owner publication is primary for SCOR's process model; use the current cited SCOR version and do not infer local implementation. [ASCM SCOR](https://scor.ascm.org/api/files/24?v=1701805144791) |
| 11 — OTIF | **1** | ASCM Dictionary 20th edition (2026), p.124 is the current owner definition; do not conflate OTIF with SCOR RL.1.1 Perfect Customer Order Fulfillment. Detailed dictionary access is member-gated. [ASCM Dictionary portal](https://learn.ascm.org/s/ascm-dictionary) |
| 11 — supplier-evaluation practice | **1 for CIPS guidance itself; not a formal standard** | CIPS is owner-published supplier-evaluation guidance, not a mandatory standard. It supports that guidance, not a universal prescribed scoring method. [CIPS guidance](https://1prd-dxp.cips.org/intelligence-hub/managing-suppliers/supplier-evaluation) |
| 11 — incoming quality control | **4** | The page gives a generic example/action, not a separately named verifiable method or standard. |
| 11 — supply diversification | **4** | Generic risk-mitigation practice in the course material; no distinct method is defined. |
| 11 — backup/alternative supplier | **4** | Generic sourcing practice, not a defined method. |
| 11 — plan/deviation/cause/action/registered-fact/forecast control cycle | **4** | Course-level control-cycle synthesis; no named external method is established. |
| 14 — Min–max | **1 for the general concept; product algorithm not verified** | ASCM Dictionary 20th edition (2026), p.116 supports the concept. The 1C ERP 2.6 table of contents is access-gated/TOC-only; it does not verify the full product algorithm or course configuration. [ASCM Dictionary portal](https://learn.ascm.org/s/ascm-dictionary) |
| 14 — replenishment by daily-consumption norm | **4** | Product/course option is mentioned, not defined as an independently verifiable general method. |
| 14 — replenishment by sales statistics | **4** | Product/course option is mentioned, not defined as an independently verifiable general method. |
| 20 — Min–max (repeated occurrence) | **1 for the general concept; product algorithm not verified** | Counted again because it occurs in a separate file; same ASCM / 1C limits as file 14. |

## Relation statement registry

### 11. `topic4_sales_purchasing_lecture.html` — 40 rows

All claims below are course assertions. Where a row references 1C, the citation supports only the described product context/capability; it does not show that all editions or local bases behave identically. D is direct except where marked otherwise.

| ID | Exact locator | Claim paraphrase | D/C/I/H; class; source; modality/audience |
|---|---|---|---|
| 11-R01 | `Как расположены процессы в 1С:ERP`, paragraph beginning `В меню учебной базы` | Sales, purchasing, warehouse/delivery and production are distinct process areas. | D; process-area distinction; course + 1C; model/student |
| 11-R02 | same heading, paragraph beginning `Поэтому в теме курса` | Course logistics links the sales/purchasing areas with warehouse/delivery and production. | D; cross-process relation; course; model/student |
| 11-R03 | same paragraph, sentence beginning `Общая схема показывает` | A process map does not assert automatic creation of one document from another. | D; document-derivation boundary; course + 1C; model/student |
| 11-R04 | `Предприятие, цепочка ценности и управленческий обзор`, opening paragraph | Resource/procurement/production/sale/delivery activities contribute along a value chain to customer value/revenue. | D; process sequence/value chain; course, Coase/Wiley and Porter/HBS cited; model/student |
| 11-R05 | same heading, management table row `Откуда берётся план?` | Sales forecasts/goals, customer orders, production norms and inventory/needs inform plans. | D; plan-input dependency; course + 1C; plan/student |
| 11-R06 | same table, row `Успеваем ли выполнить обязательства перед клиентом?` | Order quantity/amount/date and goods availability are compared with shipment/delivery. | D; plan-vs-actual; course + 1C; plan/record/student |
| 11-R07 | same table, row `Достаточно ли ресурсов?` | Production/sales need is compared with stock, reserves, transfers and expected receipts. | D; resource-availability dependency; course + 1C; forecast/student |
| 11-R08 | same table, row `Как работают закупки?` | Planned date/quantity/price are compared with receipt date/quantity/price. | D; plan-vs-record; course + 1C; plan/record/student |
| 11-R09 | same table, row `Какие задачи нужно назначить?` | Deviation/cause is paired with an owner and next action deadline. | D; responsibility/action; course; model/student |
| 11-R10 | paragraph beginning `План — ожидаемый результат или срок` | Plan and registered business event are distinct; ERP comparison uses orders, quantities, dates and amounts. | D; plan-vs-event/data comparison; course + 1C; plan/record/student |
| 11-R11 | `Понятия продажи и закупки`, table row `Потребность клиента` | A customer need is registered to align conditions and plan fulfillment. | D; need-to-plan; course; plan/student |
| 11-R12 | same table, row `Правила продажи` | Sales rules set conditions for selling goods/services to customers. | D; rule-to-transaction; course + 1C; model/student |
| 11-R13 | same table, row `Соглашение с клиентом` | Customer agreement records reusable terms for a segment or customer. | D; agreement/rule reuse; course + 1C; configuration/student |
| 11-R14 | same table, row `Договор с клиентом` | Legal contract and ERP agreement are distinct objects/roles. | D; semantic distinction; course; model/student |
| 11-R15 | same table, row `Коммерческое предложение` | Proposal carries preliminary terms and may be revised before order. | D; document lifecycle; course + 1C; plan/student |
| 11-R16 | same table, row `Заказ клиента` | Customer order records requested goods/services and terms, informing fulfillment, but is not dispatch/delivery. | D; plan-vs-event; course + 1C; plan/student |
| 11-R17 | same table, row `Потребность в обеспечении` | Supply need can be met from stock, transfer, production or purchase. | D; alternative-supply relation; course + 1C; plan/student |
| 11-R18 | same table, row `Потребность в закупке` | Purchase need is a portion of supply need planned for procurement. | D; part-of/planning; course; plan/student |
| 11-R19 | `Понятия продажи и закупки`, table row `Потребность в закупке` | Purchase need can be calculated before supplier and supplier order are selected. | D; process precedence; course + 1C; plan/student |
| 11-R20 | same table, row `Соглашение об условиях закупок` | Procurement agreement associates a supplier with payment/delivery terms and rules. | D; agreement-to-supplier/terms; course + 1C; configuration/student |
| 11-R21 | same table, row `Номенклатура поставщика` | Supplier item name may differ from enterprise item name. | D; identity distinction; course + 1C; record/student |
| 11-R22 | same table, row `Заказ поставщику` | Supplier order records planned items, supplier terms, delivery/payment dates; it is not receipt. | D; plan-vs-event; course + 1C; plan/student |
| 11-R23 | same table, row `Оформление поставки (приобретение товаров и услуг)` | Acquisition record may link to supplier order/agreement or represent separate supply. | D; document association; course + 1C; record/student |
| 11-R24 | same table, row `Поступление товара на склад` | Receipt records physical acceptance at a storage location. | D; event-to-record/location; course + 1C; event/record/student |
| 11-R25 | `Понятия продажи и закупки`, table row `Поступление товара на склад` | Purchase registration and physical receipt may be separate documents and occur in different sequence. | D; event/document sequence; course + 1C; event/record/student |
| 11-R26 | `Объекты и их состав`, opening paragraph | Reference records hold reusable information; order item/quantity/price are in document rows; reference link is not physical containment. | D; data structure/reference-vs-part-whole; course + 1C; record/student |
| 11-R27 | same heading, table row `Справочник: Партнёр` | Partner is selected as a party in a sales or purchasing process. | D; process-party association; course + 1C; record/student |
| 11-R28 | same table, row `Справочник: Контрагент` | Counterparty may be a separate order reference from partner. | D; identity/reference distinction; course + 1C; record/student |
| 11-R29 | same table, row `Справочник: Номенклатура` | Nomenclature item is reused in documents and normative data. | D; reference/reuse; course + 1C; record/student |
| 11-R30 | same table, row `Справочник: Соглашение с клиентом` | Sales agreement is linked to sales document as rules, not the specific sale fact. | D; agreement-to-document / rule-vs-event; course + 1C; configuration/student |
| 11-R31 | same table, row `Справочник: Соглашение об условиях закупок` | Procurement agreement is reused by supplier order. | D; reference/reuse; course + 1C; plan/student |
| 11-R32 | same table, row `Сопоставление номенклатуры поставщика и предприятия` | Supplier/enterprise nomenclature can be mapped to identify one item under different names. | D; identity/mapping; course + 1C; record/student |
| 11-R33 | same table, row `Договор с поставщиком` | Legal supplier contract and ERP procurement agreement are not interchangeable. | D; semantic/object distinction; course; model/student |
| 11-R34 | same table, row `Документ: Коммерческое предложение клиенту` | Proposal document carries item/quantity/price lines and may provide basis for order. | D; document structure/derivation; course + 1C; plan/student |
| 11-R35 | same table, row `Документ: Заказ клиента` | Customer order header references parties/terms while item lines carry nomenclature and order values. | D; document structure; course + 1C; plan/student |
| 11-R36 | same table, row `Документ: Заказ поставщику` | Supplier-order header and lines record supplier/terms and planned item quantities/prices. | D; document structure; course + 1C; plan/student |
| 11-R37 | same table, row `Документ: Приобретение товаров и услуг` | Acquisition document records purchase rows; physical receipt may use one or more documents. | D; document/event structure; course + 1C; record/student |
| 11-R38 | same table, row `Документ: Реализация товаров и услуг` | Sales realization records sale; stock issue may require a separate warehouse order. | D; event/document structure; course + 1C; record/student |
| 11-R39 | paragraph beginning `В практикуме студент сначала разбирает` | Supplier order is a separate procurement document, not automatically generated from customer order without need calculation and supply-source selection. | D; process/document derivation; course + 1C; plan/student |
| 11-R40 | `Риски закупки и выполнения заказа клиента`, opening paragraph beginning `Плановая дата и заказ помогают` | A plan/order indicates an obligation but does not guarantee receipt/payment/dispatch; deviation prompts fact registration and plan revision. | D; plan-vs-event/control process; course; plan/record/student |

### 12. `topic4_sales_purchasing_practicum.html` — 8 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 12-R01 | `Задача предприятия`, paragraph beginning `Заказ клиента фиксирует` | Customer order records item/service, quantity and conditions of planned sale. | D; plan/document; course-only; plan/student |
| 12-R02 | `Задача предприятия`, paragraph beginning `Заказ клиента фиксирует` | Order can be used to check supply and prepare next actions. | D; process dependency; course-only; plan/student |
| 12-R03 | `Задача предприятия`, paragraph beginning `Заказ клиента фиксирует` | Order itself does not confirm shipment. | D; plan-vs-event; course-only; plan/student |
| 12-R04 | `Задача предприятия`, paragraph beginning `Заказ клиента фиксирует` | Order itself does not confirm customer delivery. | D; plan-vs-event; course-only; plan/student |
| 12-R05 | `Задача предприятия`, paragraph beginning `Заказ клиента фиксирует` | Order itself does not confirm payment. | D; plan-vs-event; course-only; plan/student |
| 12-R06 | `Задача предприятия`, paragraph beginning `Если готового товара нет` | A customer order's fulfillment may use purchase, production or an agreed later date. | D; alternative process/plan; course-only; plan/student |
| 12-R07 | `Задача предприятия`, paragraph beginning `Если готового товара нет` | Production creates a separate material need, for which purchase is one supply option. | D; dependency/alternative supply; course-only; plan/student |
| 12-R08 | `Подробная схема объектов`, paragraph beginning `Проверяемый результат` | Saving an unposted order establishes a database record, not an actual client request, contract, fulfillment, stock movement or payment. | D; record-vs-event; course-only; plan/record/student |

**Exclusions:** grade criteria, UI click sequence, sample IDs and example values; no fulfillment event is claimed.

### 13. `topic4_purchasing_practicum.html` — 7 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 13-R01 | `Задача предприятия`, paragraph beginning `Когда для производства` | Supplier order records planned items, conditions and timing and supports control of expected execution. | D; plan/document; course + 1C; plan/student |
| 13-R02 | `Задача предприятия`, paragraph beginning `Когда для производства` | Supplier order does not prove legal agreement, actual receipt or payment. | D; plan-vs-event/legal distinction; course + 1C; plan/student |
| 13-R03 | `Задача предприятия`, paragraph beginning `В этой работе отрабатывается` | The practicum excludes supply-source selection, contract agreement, multi-delivery planning, receipt and payment. | D; scope/evidence; course-only; student task |
| 13-R04 | `Карта объектов`, paragraph beginning `Реквизит-ссылка выбирает` | Header reference selects an existing supplier or warehouse record. | D; reference; course-only; record/student |
| 13-R05 | `Карта объектов`, paragraph beginning `Реквизит-ссылка выбирает` | Item row describes a concrete item and quantity; status does not replace receipt record. | D; document structure/state-vs-event; course-only; plan/record/student |
| 13-R06 | `Готовый пример`, paragraph beginning `Откройте подготовленный заказ` | Example shows assigned status `Подтвержден` separately from calculated state `Ожидается поступление`. | D; state distinction; course-only; example/student |
| 13-R07 | `Что создаёт студент`, paragraph beginning `Копирование должно перенести` | Copy preserves existing item/price association without requiring duplicate master-data records. | D; identity/reference reuse; course + 1C; plan/record/student |

**Exclusions:** screen navigation, identifiers, sample quantities/dates, and any inference that saved order was received or paid.

### 14. `topic4_logistics_lecture.html` — 18 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 14-R01 | `Задача предприятия и движение товара`, paragraph beginning `Предприятие должно понимать` | Supplier order/document/receipt and stock balance are separate information states in the goods flow. | D; plan-vs-event/record; course + 1C; plan/event/student |
| 14-R02 | `Задача предприятия и движение товара`, paragraph beginning `Предприятие должно понимать` | Supplier document quantity is distinct from warehouse-accepted quantity. | D; provenance/quantity; course + 1C; record/event/student |
| 14-R03 | `Задача предприятия и движение товара`, paragraph beginning `Предприятие должно понимать` | Receipt event differs from dated stock snapshot. | D; event-vs-record/time; course + 1C; event/record/student |
| 14-R04 | `Понятия, которые связывают складские данные`, row `Склад, помещение и ячейка` | Location granularity depends on warehouse configuration. | C; location/configuration; course + 1C; model/student |
| 14-R05 | same table, row `Учётный и фактический остаток` | Recorded balance differs from counted physical quantity. | D; measurement/provenance; course + 1C; record/event/student |
| 14-R06 | same table, row `Резерв и свободное количество` | Reservation reduces free quantity under stated assumptions. | C; calculation/dependency; course + 1C; record/student |
| 14-R07 | same table, row `Инвентаризация и пересчёт` | Inventory count and later adjustment/recording are distinct steps. | D; process/event; course + 1C; event/record/student |
| 14-R08 | `Сигнал, проверка и решение`, row `Учёт не совпадает с пересчётом` | Equal shortage/surplus does not establish misclassification as the cause. | H; causal hypothesis; course; hypothesis/student |
| 14-R09 | `Поддержание запаса и обеспечение конкретного заказа`, paragraph/table row on demand and stock | Demand/free stock/reserves/receipts inform date-specific coverage forecast. | C; calculation/dependency; course + 1C; forecast/student |
| 14-R10 | `Два разбора на одной номенклатурной позиции`, subheading `Заказ клиента: прогноз отделён от фактической выдачи`, paragraph beginning `В отдельном срезе` | Warehouse issue and customer delivery confirmation are separate events. | D; event distinction; course + 1C; event/record/student |
| 14-R11 | `Поддержание запаса и обеспечение конкретного заказа`, paragraph beginning `Поддержание запаса отвечает` | General stock replenishment differs from coverage for one customer order. | D; scope/process distinction; course + 1C; plan/student |
| 14-R12 | `Возможности склада и вопросы к данным`, table row `10. Управление запасами` | Replenishment recommendation depends on balance, consumption, method parameters and expected receipts. | D; calculation dependency; course + 1C; forecast/student |
| 14-R13 | `Поддержание запаса и обеспечение конкретного заказа`, paragraph beginning `Поддержание запаса отвечает` | Min–max minimum and maximum parameters govern common-stock replenishment. | D; replenishment rule; course + 1C; plan/student; concept also supported by ASCM 20e, product algorithm not verified |
| 14-R14 | `Поддержание запаса и обеспечение конкретного заказа`, paragraph beginning `Поддержание запаса отвечает` | Daily-consumption norm may be used as a replenishment calculation input. | D; calculation dependency; course + 1C; forecast/student |
| 14-R15 | `Поддержание запаса и обеспечение конкретного заказа`, paragraph beginning `Поддержание запаса отвечает` | Sales statistics may be used as a replenishment calculation input. | D; calculation dependency; course + 1C; forecast/student |
| 14-R16 | `Поддержание запаса и обеспечение конкретного заказа`, paragraph beginning `Обеспечение конкретного заказа` | Particular-order coverage is distinct from a general-stock replenishment recommendation. | D; scope/process distinction; course + 1C; forecast/student |
| 14-R17 | same heading, comparison table row `Режим обеспечения «за счёт запасов»` | Existing stock plus recommended replenishment may cover order demand. | D; calculation/dependency; course + 1C; forecast/student; example values not generalized |
| 14-R18 | same comparison table, row `Режим «независимо от поддержания запасов»` | Order-specific coverage calculation may ignore current stock and expected receipts under the selected mode. | D; calculation/mode; course + 1C; forecast/student; product-specific mode, not a general method |

**Exclusions:** serial tracking and other warehouse features are not general methods; UI routes and product modes stay outside the general-method count. Min–max is verified only as a concept by ASCM 20e; this page is not a full algorithm specification.

### 15. `topic4_logistics_practicum.html` — 7 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 15-R01 | `Почему потребность производства относится к логистике`, paragraph beginning `Производственный этап требует` | A production phase requires material quantity by a desired date. | D; demand/time dependency; course; plan/student |
| 15-R02 | `Почему потребность производства относится к логистике`, paragraph beginning `Производственный этап требует` | If free stock is insufficient, supply may be planned via supplier purchase or transfer. | D; alternative supply; course; plan/student |
| 15-R03 | `Почему потребность производства относится к логистике`, paragraph beginning `Производственный этап требует` | Receipt is followed by acceptance, placement, and delivery to the production unit. | D; event/process sequence; course + cited 1C documentation; event/plan/student |
| 15-R04 | `Почему потребность производства относится к логистике`, paragraph beginning `Производственный этап требует` | Production phase, procurement, and warehouse operations relate to one need but use distinct records/operations. | D; process/data distinction; course; model/student |
| 15-R05 | `Задание`, step 2; `Лист ответа`, row `Источник потребности` | Student identifies a selected row whose source is `Этап производства`. | D; source/record; course + cited product documentation; record/student |
| 15-R06 | `Лист ответа`, row `Действие и состояние` | Suggested action and status fields describe planned supply state, not an operation document. | D; state-vs-document; course + 1C; plan/record/student |
| 15-R07 | `Лист ответа`, row `Заказ на поступление` | Order-on-receipt reference indicates planned receipt, not confirmed warehouse acceptance. | D; plan-vs-event; course + 1C; plan/student |

**Exclusions:** task is read-only; no data creation/change/posting. Generic UI steps and sample IDs are excluded.

### 16. `topic5_finance_lecture.html` — 4 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 16-R01 | `#topic-5-lecture`, paragraph beginning `Платёжный календарь` | Payment calendar represents dated planned inflows/outflows. | D; temporal plan; course + cited 1C Treasury page; plan/student |
| 16-R02 | `#topic-5-lecture`, paragraph beginning `Планируемый платёж` | Planned payment is an expected movement of money on a date, not actual payment. | D; plan-vs-event; course + 1C; plan/student |
| 16-R03 | `#topic-5-lecture`, paragraph beginning `Планируемый платёж` | Actual payment is a completed and registered movement distinct from the plan. | D; event-to-record; course + 1C; event/record/student |
| 16-R04 | `#topic-5-lecture`, calculation block `Остаток на конец дня` | Closing balance is beginning balance plus receipts minus payments. | D; calculation; course; forecast/accounting model/student |

**Exclusions:** no payment execution is observed; read-only introduction. Arithmetic is a course calculation, not independently verified financial advice.

### 17. `topic5_finance_practicum.html` — 4 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 17-R01 | `#topic-5-practice`, table row `Понедельник; начальный остаток — 200 тыс. руб.` | Monday closing balance is derived from beginning balance and that day's payment. | D; calculation; course-only synthetic inputs; forecast/student |
| 17-R02 | same table, row `Вторник` | Tuesday closing balance includes the prior balance and Tuesday payment. | D; calculation/temporal dependency; course-only synthetic inputs; forecast/student |
| 17-R03 | same table, row `Среда` | Wednesday inflow changes later balance but does not erase the earlier Tuesday deficit. | D; temporal/calculation; course-only synthetic inputs; forecast/student |
| 17-R04 | `#topic-5-practice`, `Вопросы для проверки`, bullet beginning `Почему положительный остаток в конце среды` | Positive Wednesday balance does not remove the earlier forecast deficit. | D; temporal/calculation; course-only; forecast/student |

**Exclusions:** synthetic values and arithmetic instances are not general enterprise facts; no bank event is asserted.

### 18. `topic6_data_lecture.html` — 6 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 18-R01 | `#topic-6-lecture`, paragraph beginning `Основные данные` | Reference/master data is reused across operations, unlike a line describing one transaction. | D; reuse/data-structure; course; model/student |
| 18-R02 | same heading, paragraph beginning `Справочник` | A directory record may be selected in an order line. | D; reference/reuse; course; record/student |
| 18-R03 | same heading, paragraph beginning `Документ` | Document records a particular business operation or intention to perform it. | D; record/modality; course; plan/record/student |
| 18-R04 | same heading, paragraph beginning `В форме заказа поставщику` | The form displays separate supplier-nomenclature and enterprise-nomenclature columns. | D; data-structure/identity distinction; course; record/student |
| 18-R05 | `Основные данные и данные операций`, paragraph beginning `В форме заказа поставщику` | The page does not verify a mapping between the two columns. | H; identity/evidence boundary; course; record/student |
| 18-R06 | `Разбор строки`, paragraph beginning `Количество относится` | Quantity and price belong to the specific order line, not solely to the nomenclature card. | D; data-structure/attribute; course; plan/record/student |

**Exclusions:** standalone definitions of “reference” and “document” are not counted unless they assert a relation; no automatic MDM/mapping capability is inferred.

### 19. `topic6_data_practicum.html` — 6 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 19-R01 | `#topic-6-practice`, step 3, row `Запись о номенклатуре` | Reference entry differs from an operational document row. | D; data-structure; course-only; model/student |
| 19-R02 | same step, row `Колонка «Номенклатура поставщика»` | Supplier nomenclature is a separate field/value from enterprise nomenclature. | D; identity/data structure; course-only; record/student |
| 19-R03 | same step, row `Колонка «Номенклатура»` | Mapping between supplier and enterprise fields is not established by their labels alone. | H; identity/evidence; course-only; record/student |
| 19-R04 | same step, row `Количество и цена в строке заказа` | Quantity and price are attributes of a procurement operation row. | D; data-structure; course-only; plan/student |
| 19-R05 | `#topic-6-practice`, paragraph beginning `Результат` | The source→column→operation chain is an instructional schema; the two-column mapping remains a hypothesis. | D/H; data provenance/identity; course-only; model/student |
| 19-R06 | `#topic-6-practice`, task list item beginning `Предложите три проверки качества` | Student-proposed quality checks are not verified automatic system controls. | D; evidence/scope boundary; course-only; student task |

**Exclusions:** read-only student task; no inference of system mapping, automatic controls, or populated live records.

### 20. `topic4_warehouse_practicum.html` — 19 rows

| ID | Exact locator | Claim paraphrase | Evidence; class; source; modality/audience |
|---|---|---|---|
| 20-R01 | `Вход из предыдущего задания: закупка и приёмка`, source-table row `Заказ поставщику УЧ-ЗП-01` | Supplier order records planned quantity/date. | D; plan; course-only synthetic case; plan/student |
| 20-R02 | same source table, row `Документ поставщика УЧ-ДП-01` | Supplier document records supplier-declared quantity and references the order. | D; document/provenance; course-only synthetic case; record/student |
| 20-R03 | `Отдельная независимая проверка пополнения`, input table row `Метод` | If free stock is below the minimum, the teaching rule recommends replenishing toward the maximum. | C; replenishment rule/calculation; course-only synthetic inputs; plan/student; not a product algorithm |
| 20-R04 | same source table, row `Запись приёмки УЧ-ПР-01` | Receipt record links to the order and supplier document. | D; reference/provenance; course-only; record/student |
| 20-R05 | `Вход из предыдущего задания: закупка и приёмка`, source-table row `Запись приёмки УЧ-ПР-01`, column `Количество` | Receipt record states quantity accepted by warehouse. | D; event-to-record/quantity; course-only; record/student |
| 20-R06 | same source table, row `Срез учётного остатка` for characteristic A | Dated snapshot records accounting balance at a moment/location. | D; record/time/location; course-only synthetic case; record/student |
| 20-R07 | `Часть А. Учётный остаток и пересчёт`, table row `Крепёжный элемент учебный · характеристика А` | Counted quantity for A differs from its accounting balance. | D; measurement/variance; course-only synthetic case; event/record/student |
| 20-R08 | same table, row `Крепёжный элемент учебный · характеристика Б` | Counted quantity for B differs from its accounting balance. | D; measurement/variance; course-only synthetic case; event/record/student |
| 20-R09 | `Часть А`, paragraph after table beginning `Проверяемый результат` | Offset shortage/surplus does not prove the two characteristics were misclassified. | H; causal hypothesis; course-only; hypothesis/student |
| 20-R10 | `Часть Б. Обеспечение заказа клиента`, table row `Заказ клиента УЧ-ЗК-01` | Customer order records a quantity and agreed due date. | D; plan/commitment; course-only synthetic case; plan/student |
| 20-R11 | same table, row `Срез запаса и резервов` | Free stock is calculated from stock less other reservations, under stated assumptions. | C; calculation/dependency; course-only synthetic case; forecast/student |
| 20-R12 | same table, row `Заказ поставщику УЧ-ЗП-02` | Open supplier order represents expected replenishment by a planned date. | D; forecast/plan; course-only synthetic case; plan/student |
| 20-R13 | same table, row `Сообщение поставщика о переносе` | Supplier message changes expected receipt date, not actual receipt. | D; forecast-vs-event; course-only synthetic case; forecast/student |
| 20-R14 | same table, row `Складская запись выдачи УЧ-ВЫД-01` | Warehouse issue records quantity issued against customer order. | D; event-to-record; course-only synthetic case; record/event/student |
| 20-R15 | same table, row `Подтверждение доставки УЧ-ДОСТ-01` | Customer delivery confirmation is distinct from warehouse issue. | D; event distinction; course-only synthetic case; event/record/student |
| 20-R16 | same table, row `Запись приёмки УЧ-ПР-02` | Later replenishment receipt records the quantity received against supplier order. | D; event-to-record/reference; course-only synthetic case; event/record/student |
| 20-R17 | same table, row `Складская запись выдачи УЧ-ВЫД-02` | Later warehouse issue records quantity issued against customer order. | D; event-to-record/reference; course-only synthetic case; event/record/student |
| 20-R18 | same table, row `Подтверждение доставки УЧ-ДОСТ-02` | Later customer delivery confirmation is a separate event from warehouse issue. | D; event distinction; course-only synthetic case; event/record/student |
| 20-R19 | `Часть Б`, paragraph beginning `В условных выписках нет записи о пересогласовании срока` | Late delivery does not establish prior customer agreement to a revised due date. | I; temporal/evidence boundary; course-only synthetic case; hypothesis/student |

**Exclusions / limits:** the teacher-only interface-route section is not counted as student evidence; warehouse routes were only demonstrated and no records were created, posted or changed. Synthetic item/characteristic IDs, dates, quantities and amounts illustrate record relationships, not external facts. The student task is read-only. Late-delivery/warehouse-issue/customer-receipt claims remain separate events. The Min–max page expressly presents an independent exercise, not the exact algorithm/configuration of a 1C base.

## Final limitations

- Every row is sourced to student-facing course text; `D` does not mean independently verified. Product-owner citations verify described product concepts only where the cited material was accessible and exact; they do not prove course-base setup or real enterprise outcomes.
- State, report, order, forecast, event, and physical occurrence are distinct modalities. In particular, an order/status/output report is not proof of receipt, dispatch, delivery, payment, maintenance, or production.
- Counts are row counts under the declared statement grain. Independent primary-source verification of every domain claim is not claimed. Rows marked I/H remain interpretations/hypotheses, not facts.

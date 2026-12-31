"""Negative and publication-contract tests for the stdlib ontology validator."""

from __future__ import annotations

import copy
import json
from pathlib import Path
import shutil
import tempfile
import unittest

from ontology.validate_knowledge_ontology import ROOT, _locator_matches_source, validate_coverage_state, validate_event_claim, validate_ontology, validate_relation_candidate_register
from ontology.build_knowledge_ontology_bundle import coverage_date_matches_scope


class OntologyValidatorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.root = ROOT
        cls.data = json.loads((ROOT / "ontology/knowledge_ontology.json").read_text(encoding="utf-8"))
        cls.manifest = json.loads((ROOT / "ontology/source_corpus_manifest.json").read_text(encoding="utf-8"))

    def validate(self, data=None, manifest=None, root=None):
        return validate_ontology(
            data=copy.deepcopy(self.data if data is None else data),
            root=self.root if root is None else root,
            manifest_data=copy.deepcopy(self.manifest if manifest is None else manifest),
        )

    def copy_root_with_crosswalk(self, product: dict, destination: Path) -> Path:
        """Create a lightweight test root with symlinked inputs and an injected crosswalk."""
        for child in self.root.iterdir():
            target = destination / child.name
            if child.name != "ontology":
                target.symlink_to(child, target_is_directory=child.is_dir())
                continue
            target.mkdir()
            for ontology_child in child.iterdir():
                copy_target = target / ontology_child.name
                if ontology_child.name == "erp_product_crosswalk.json":
                    copy_target.write_text(json.dumps(product), encoding="utf-8")
                else:
                    copy_target.symlink_to(ontology_child, target_is_directory=ontology_child.is_dir())
        return destination

    def assert_issue(self, errors: list[str], fragment: str) -> None:
        self.assertTrue(any(fragment in error for error in errors), f"Expected {fragment!r}; got {errors!r}")

    def test_current_repository_passes_complete_publication_validator(self):
        self.assertEqual([], self.validate())

    def test_source_quality_and_assessment_date_are_explicit_unassessed_metadata(self):
        data = copy.deepcopy(self.data)
        self.assertTrue(all(row["sourceQuality"] == "not-assessed" for row in data["sourceAssertions"]))
        self.assertEqual("documented", data["meta"]["sourceCorpusReview"]["assessmentDate"]["status"])
        self.assertEqual("2026-12-31", data["meta"]["sourceCorpusReview"]["assessmentDate"]["date"])
        self.assertTrue(all(row["reviewScope"]["assessmentDate"] == "2026-12-31" for row in data["coverage"]))
        self.assertEqual([], self.validate(data))

        data["sourceAssertions"][0]["sourceQuality"] = "secondary-only"
        data["sourceAssertions"][0]["evidenceDirectness"] = "direct"
        self.assertEqual([], self.validate(data))
        data["sourceAssertions"][0]["evidenceDirectness"] = "secondary-only"
        self.assert_issue(self.validate(data), "has invalid evidenceDirectness")

    def test_documented_assessment_date_requires_iso_date_and_provenance(self):
        data = copy.deepcopy(self.data)
        date_record = data["meta"]["sourceCorpusReview"]["assessmentDate"]
        date_record.update({"status": "documented", "date": "2026-12-31", "provenance": "G004 scope revalidation"})
        self.assertEqual([], self.validate(data))
        data["coverage"][0]["reviewScope"]["assessmentDate"] = "2026-12-30"
        self.assert_issue(self.validate(data), "not bound to the reviewed corpus/version/scope")
        data["coverage"][0]["reviewScope"]["assessmentDate"] = "2026-12-31"
        date_record["provenance"] = ""
        self.assert_issue(self.validate(data), "documented assessmentDate requires an ISO date and provenance")

    def test_not_recorded_assessment_date_binds_coverage_without_inventing_date(self):
        data = copy.deepcopy(self.data)
        date_record = data["meta"]["sourceCorpusReview"]["assessmentDate"]
        date_record.clear()
        date_record.update({"status": "not-recorded", "reason": "No date is recorded for this scoped review."})
        for row in data["coverage"]:
            row["reviewScope"].pop("assessmentDate", None)
        self.assertEqual([], self.validate(data))
        data["coverage"][0]["reviewScope"]["assessmentDate"] = "2026-12-31"
        self.assert_issue(self.validate(data), "not bound to the reviewed corpus/version/scope")

    def test_builder_binds_documented_and_not_recorded_review_dates(self):
        scope = {"assessmentDate": "2026-12-31"}
        documented = {"status": "documented", "date": "2026-12-31", "provenance": "G004 review"}
        self.assertTrue(coverage_date_matches_scope(scope, documented))
        self.assertFalse(coverage_date_matches_scope({"assessmentDate": None}, documented))
        not_recorded = {"status": "not-recorded", "date": None, "reason": "No date is recorded."}
        self.assertTrue(coverage_date_matches_scope({}, not_recorded))
        self.assertTrue(coverage_date_matches_scope({"assessmentDate": None}, not_recorded))
        self.assertFalse(coverage_date_matches_scope(scope, not_recorded))

    def test_unknown_is_rejected_as_kind_even_if_listed_in_metadata(self):
        data = copy.deepcopy(self.data)
        data["meta"]["kindVocabulary"].append("unknown")
        self.assert_issue(self.validate(data), "kindVocabulary must include unclassified and must not include unknown")
        data["terms"][0]["kind"] = "unknown"
        self.assert_issue(self.validate(data), "has invalid kind")

    def test_evidence_status_vocabulary_must_be_present_nonempty_and_well_formed(self):
        invalid_vocabularies = {
            "missing": None,
            "empty": [],
            "malformed": [[]],
        }
        for case, vocabulary in invalid_vocabularies.items():
            with self.subTest(case=case):
                data = copy.deepcopy(self.data)
                if case == "missing":
                    data["meta"].pop("evidenceStatusVocabulary", None)
                else:
                    data["meta"]["evidenceStatusVocabulary"] = vocabulary
                self.assert_issue(self.validate(data=data), "meta.evidenceStatusVocabulary")

    def test_reviewed_html_count_must_match_source_manifest(self):
        data = copy.deepcopy(self.data)
        data["meta"]["pagesReviewed"] -= 1
        self.assert_issue(self.validate(data=data), "meta.pagesReviewed is stale")

    def test_material_availability_accepts_supported_vocabulary_only(self):
        data = copy.deepcopy(self.data)
        data["coverage"][0]["materialAvailability"]["status"] = "partial"
        self.assertEqual([], self.validate(data=data))
        data["coverage"][0]["materialAvailability"]["status"] = "absent"
        self.assert_issue(self.validate(data=data), "has invalid status")

    def test_coverage_locator_anchor_must_resolve(self):
        data = copy.deepcopy(self.data)
        assertion_id = data["coverage"][0]["materialAvailability"]["sourceAssertionId"]
        assertion = next(row for row in data["sourceAssertions"] if row["id"] == assertion_id)
        assertion["locator"] = "index.html#missing-topic-anchor, material section"
        self.assert_issue(self.validate(data=data), "references missing HTML anchor #missing-topic-anchor")

    def test_duplicate_namespace_id_is_rejected(self):
        data = copy.deepcopy(self.data)
        data["sources"][0]["id"] = data["terms"][0]["id"]
        errors = self.validate(data)
        self.assert_issue(errors, "ID namespaces term/source overlap")

    def test_dangling_method_assertion_reference_is_rejected(self):
        data = copy.deepcopy(self.data)
        data["methodPractices"][0]["sourceAssertionId"] = "assertion-does-not-exist"
        errors = self.validate(data)
        self.assert_issue(errors, "methodPractice")
        self.assert_issue(errors, "missing source assertion")

    def test_not_assessed_coverage_cannot_carry_evidence(self):
        data = copy.deepcopy(self.data)
        delivery = data["coverage"][0]["deliveryStatus"]
        delivery["evidenceIds"] = ["assert-coverage-topic-1-materials"]
        errors = self.validate(data)
        self.assert_issue(errors, "coverage topic 1 deliveryStatus not-assessed cannot carry evidence refs")

    def test_material_coverage_needs_direct_coverage_assertion(self):
        data = copy.deepcopy(self.data)
        data["coverage"][0]["materialAvailability"] = {"status": "available", "evidenceIds": []}
        errors = self.validate(data)
        self.assert_issue(errors, "coverage topic 1 materialAvailability status available requires direct evidence")

    def test_manifest_must_include_each_topic_linked_student_page(self):
        manifest = copy.deepcopy(self.manifest)
        manifest["corpus"] = [row for row in manifest["corpus"] if row["path"] != "topic4_warehouse_practicum.html"]
        errors = self.validate(manifest=manifest)
        self.assert_issue(errors, "student-facing topic4_warehouse_practicum.html must be in the source corpus")
        self.assert_issue(errors, "unclassified local HTML link in topic-4")

    def test_teacher_page_must_be_explicitly_excluded(self):
        manifest = copy.deepcopy(self.manifest)
        manifest["exclusions"] = [item for item in manifest["exclusions"] if "topic4_warehouse_teacher_plan.html" not in item.get("paths", [])]
        errors = self.validate(manifest=manifest)
        self.assert_issue(errors, "topic4_warehouse_teacher_plan.html must be excluded explicitly")

    def test_per_file_audit_counts_must_match_reconciled_report(self):
        manifest = copy.deepcopy(self.manifest)
        row = next(row for row in manifest["corpus"] if row["path"] == "topic4_sales_purchasing_lecture.html")
        row["auditCounts"]["relationStatements"] += 1
        errors = self.validate(manifest=manifest)
        self.assert_issue(errors, "per-file auditCounts do not match")

    def test_unregistered_candidate_must_be_explicitly_excluded(self):
        manifest = copy.deepcopy(self.manifest)
        row = next(row for row in manifest["corpus"] if row["path"] == "assets/downloads/erp_concept_v8.pdf")
        row["candidateExclusions"] = [item for item in row["candidateExclusions"] if item["auditCandidateId"] != "PDF-M02"]
        errors = self.validate(manifest=manifest)
        self.assert_issue(errors, "named candidate register mismatch")

    def test_local_source_anchor_must_exist(self):
        data = copy.deepcopy(self.data)
        source = next(row for row in data["sources"] if row["uri"] == "lecture2_student_guide.html#common-definitions")
        source["uri"] = "lecture2_student_guide.html#anchor-that-does-not-exist"
        for assertion in data["sourceAssertions"]:
            if assertion.get("sourceId") == source["id"]:
                assertion["sourceBasis"]["uri"] = source["uri"]
        errors = self.validate(data)
        self.assert_issue(errors, "references missing HTML anchor")

    def test_existing_local_html_fragment_is_accepted(self):
        self.assertEqual([], self.validate())

    def test_explicit_locator_fragment_must_exist_in_local_html_source(self):
        data = copy.deepcopy(self.data)
        assertion = next(row for row in data["sourceAssertions"] if row["id"] == "assert-relation-003")
        assertion["locator"] = "lecture2_student_guide.html#missing-locator-fragment, dispatching signal table"
        assertion["sourceBasis"]["locator"] = assertion["locator"]
        self.assert_issue(self.validate(data), "missing local HTML fragment")

    def test_explicit_fragments_in_non_html_sources_are_not_inspected(self):
        source = {"uri": "assets/downloads/erp_concept_v8.pdf"}
        self.assertTrue(_locator_matches_source("assets/downloads/erp_concept_v8.pdf#page-999", source, self.root))

    def test_invalid_relation_direction_is_rejected(self):
        data = copy.deepcopy(self.data)
        data["links"][0]["direction"] = "target_to_source"
        errors = self.validate(data)
        self.assert_issue(errors, "term relation 1 has invalid direction")

    def test_crosswalk_evidence_heading_must_exist(self):
        data = copy.deepcopy(self.data)
        crosswalk_path = self.root / data["meta"]["productCrosswalk"]["path"]
        product = json.loads(crosswalk_path.read_text(encoding="utf-8"))
        product["erpFunctionality"][0]["courseMapping"]["evidence"][0]["heading"] = "A heading that is not in the source page"
        with tempfile.TemporaryDirectory(prefix="ontology-validator-") as temp_dir:
            root = self.copy_root_with_crosswalk(product, Path(temp_dir))
            errors = self.validate(data, root=root)
        self.assert_issue(errors, "heading locator not found")

    def test_entity_level_is_separate_from_unresolved_classification(self):
        data = copy.deepcopy(self.data)
        by_id = {row["id"]: row for row in data["terms"]}
        self.assertEqual("classified", by_id["zakaz-na-remont"]["classificationStatus"])
        self.assertEqual("class", by_id["zakaz-na-remont"]["entityLevel"])
        self.assertEqual("unresolved", by_id["rekvizit"]["classificationStatus"])
        self.assertNotIn("entityLevel", by_id["rekvizit"])
        by_id["rekvizit"]["entityLevel"] = "unknown"
        self.assert_issue(self.validate(data), "unresolved term rekvizit must omit entityLevel")

        data = copy.deepcopy(self.data)
        by_id = {row["id"]: row for row in data["terms"]}
        by_id["rekvizit"]["classificationStatus"] = "classified"
        self.assert_issue(self.validate(data), "classified term rekvizit needs class/instance entityLevel")
        by_id["rekvizit"]["entityLevel"] = "class"
        self.assert_issue(self.validate(data), "unclassified term rekvizit cannot have a classified entityLevel")

    def test_candidate_type_vocabulary_and_object_field_row_document_standard_distinctions(self):
        data = copy.deepcopy(self.data)
        by_id = {row["id"]: row for row in data["terms"]}
        self.assertIn("Поле", by_id["rekvizit"]["definitions"][0]["text"])
        self.assertIn("одной позиции операции", by_id["stroka-dokumenta"]["definitions"][0]["text"].lower())
        self.assertEqual("unclassified", by_id["rekvizit"]["kind"])
        self.assertEqual("unclassified", by_id["stroka-dokumenta"]["kind"])
        self.assertEqual("document", by_id["zakaz-na-remont"]["kind"])
        standard = next(row for row in data["methodPractices"] if row["candidateType"] == "standard")
        self.assertEqual("method-006", standard["id"])
        self.assertEqual([], self.validate(data))

        for invalid in ("object", "field", "row", "document", "unknown"):
            with self.subTest(candidateType=invalid):
                changed = copy.deepcopy(self.data)
                changed["methodPractices"][0]["candidateType"] = invalid
                self.assert_issue(self.validate(changed), "has invalid candidateType")

    def test_assertion_epistemic_target_provenance_and_evidence_axes_stay_separate(self):
        data = copy.deepcopy(self.data)
        by_id = {row["id"]: row for row in data["sourceAssertions"]}
        inference = by_id["assert-relation-001"]
        hypothesis = by_id["assert-relation-007"]
        self.assertEqual("inference", inference["epistemicType"])
        self.assertEqual("indirect", inference["evidenceDirectness"])
        self.assertEqual("indirect", inference["evidenceStatus"])
        self.assertTrue(inference["publishable"])
        self.assertEqual("hypothesis", hypothesis["epistemicType"])
        self.assertEqual({"type": "relation", "id": "assert-relation-007", "from": "analitik", "to": "zapis-spravochnika"}, hypothesis["target"])
        self.assertEqual("not-assessed", inference["polarityAssessment"])
        self.assertNotIn("claimPolarity", inference)
        self.assertEqual([], self.validate(data))

        inference["evidenceDirectness"] = "direct"
        errors = self.validate(data)
        self.assert_issue(errors, "indirect status must remain indirect")
        self.assert_issue(errors, "inference/hypothesis cannot be direct source wording")

        data = copy.deepcopy(self.data)
        hypothesis = next(row for row in data["sourceAssertions"] if row["id"] == "assert-relation-007")
        hypothesis["publishable"] = True
        self.assert_issue(self.validate(data), "hypothesis/unresolved claim cannot be published")

        data = copy.deepcopy(self.data)
        inference = next(row for row in data["sourceAssertions"] if row["id"] == "assert-relation-001")
        inference.pop("sourceBasis")
        self.assert_issue(self.validate(data), "sourceBasis must retain its sourceId and locator")

        data = copy.deepcopy(self.data)
        assertion = data["sourceAssertions"][0]
        assertion["polarityAssessment"] = "assessed"
        assertion["claimPolarity"] = "not-assessed"
        self.assert_issue(self.validate(data), "assessed polarity must be positive or negative")

        data = copy.deepcopy(self.data)
        assertion = data["sourceAssertions"][0]
        assertion["polarityAssessment"] = "assessed"
        assertion["claimPolarity"] = "negative"
        self.assertEqual([], self.validate(data))

    def test_contradicted_evidence_is_not_a_negative_claim_and_cannot_be_sufficient(self):
        data = copy.deepcopy(self.data)
        original = data["sourceAssertions"][0]
        contradicted = copy.deepcopy(original)
        contradicted.update({
            "id": "assert-synthetic-contradicted",
            "evidenceStatus": "contradicted",
            "evidenceSufficiency": "insufficient",
            "epistemicType": "source-wording",
            "publishable": False,
            "polarityAssessment": "not-assessed",
        })
        contradicted.pop("claimPolarity", None)
        data["sourceAssertions"].append(contradicted)
        data["meta"]["sourceAssertionCount"] = len(data["sourceAssertions"])
        self.assertEqual([], self.validate(data))
        self.assertNotIn("claimPolarity", contradicted)
        self.assertEqual("not-assessed", contradicted["polarityAssessment"])

        contradicted["evidenceSufficiency"] = "sufficient"
        self.assert_issue(self.validate(data), "contradicted evidence cannot be sufficient")

    def test_relation_cannot_publish_hypothesis_or_unpublishable_assertion(self):
        data = copy.deepcopy(self.data)
        link = next(row for row in data["links"] if row["sourceAssertionId"] == "assert-relation-007")
        link["publishable"] = True
        errors = self.validate(data)
        self.assert_issue(errors, "cannot publish an assertion without assertion-level publication permission")
        self.assert_issue(errors, "cannot publish a hypothesis/unresolved assertion")

    def test_unsupported_term_classifications_remain_unresolved(self):
        data = copy.deepcopy(self.data)
        terms = {row["id"]: row for row in data["terms"]}
        for term_id in ("brigada", "dostupnoe-kolichestvo"):
            self.assertEqual("unclassified", terms[term_id]["kind"])
            self.assertEqual("unresolved", terms[term_id]["classificationStatus"])
            self.assertNotIn("entityLevel", terms[term_id])
        self.assertEqual("Запись о группе исполнителей, которой можно назначить работу.", terms["brigada"]["definitions"][0]["text"])
        self.assertEqual("direct", next(row for row in data["sourceAssertions"] if row["id"] == "assert-brigada-01")["evidenceStatus"])
        self.assertFalse(terms["dostupnoe-kolichestvo"]["legacyDefinitions"][0]["publishable"])
        self.assertEqual([], self.validate(data))

    def test_event_record_act_does_not_establish_physical_occurrence(self):
        evidence = {
            "record-assertion": {"claimType": "event", "epistemicType": "source-wording", "evidenceStatus": "direct", "evidenceDirectness": "direct", "locator": "record metadata", "target": {"type": "event", "id": "record-created", "eventType": "record-act", "aspect": "record-act"}},
            "event-assertion": {"claimType": "event", "epistemicType": "source-wording", "evidenceStatus": "direct", "evidenceDirectness": "direct", "locator": "checked event observation", "target": {"type": "event", "id": "physical-operation", "eventType": "physical-occurrence", "aspect": "physical-occurrence"}},
            "date-assertion": {"claimType": "event", "epistemicType": "source-wording", "evidenceStatus": "direct", "evidenceDirectness": "direct", "locator": "checked occurrence date", "target": {"type": "event", "id": "physical-operation", "eventType": "physical-occurrence", "aspect": "event-date"}},
            "actor-assertion": {"claimType": "event", "epistemicType": "source-wording", "evidenceStatus": "direct", "evidenceDirectness": "direct", "locator": "checked actor", "target": {"type": "event", "id": "physical-operation", "eventType": "physical-occurrence", "aspect": "actor"}},
            "ordinary-definition": {"claimType": "definition", "epistemicType": "source-wording", "evidenceStatus": "direct", "evidenceDirectness": "direct", "locator": "definition locator", "target": {"type": "term", "id": "term-1"}},
        }
        record_act = {
            "id": "record-created", "eventType": "record-act",
            "evidenceRefs": [{"assertionId": "record-assertion"}],
        }
        self.assertEqual([], validate_event_claim(record_act, evidence))
        physical_from_record = {
            "id": "physical-operation", "eventType": "physical-occurrence",
            "evidenceRefs": [{"assertionId": "record-assertion"}],
            "eventDate": "2026-01-02", "eventDateEvidenceRefs": [{"assertionId": "record-assertion"}],
            "actor": "operator", "actorEvidenceRefs": [{"assertionId": "record-assertion"}],
        }
        errors = validate_event_claim(physical_from_record, evidence)
        self.assertTrue(any("does not target this event and physical-occurrence" in error for error in errors))
        physical = {
            **physical_from_record,
            "evidenceRefs": [{"assertionId": "event-assertion"}],
            "eventDateEvidenceRefs": [{"assertionId": "date-assertion"}],
            "actorEvidenceRefs": [{"assertionId": "actor-assertion"}],
        }
        self.assertEqual([], validate_event_claim(physical, evidence))
        for field in ("evidenceRefs", "eventDateEvidenceRefs", "actorEvidenceRefs"):
            forged = copy.deepcopy(physical)
            forged[field] = [{"assertionId": "ordinary-definition", "evidenceKind": "event-observation"}]
            self.assertTrue(any("event-specific source assertion" in error for error in validate_event_claim(forged, evidence)))
        wrong_date = copy.deepcopy(physical)
        wrong_date["eventDateEvidenceRefs"] = [{"assertionId": "actor-assertion"}]
        self.assertTrue(any("does not target this event and event-date" in error for error in validate_event_claim(wrong_date, evidence)))
        for field in ("eventDateEvidenceRefs", "actorEvidenceRefs"):
            without_evidence = copy.deepcopy(physical)
            without_evidence[field] = []
            self.assertTrue(any(f"{field} is required" in error for error in validate_event_claim(without_evidence, evidence)))

    def test_relation_decision_reason_does_not_upgrade_status_or_presentation_permission(self):
        data = copy.deepcopy(self.data)
        conditional = next(row for row in data["links"] if row["sourceAssertionId"] == "assert-relation-001")
        self.assertEqual("accepted-conditional", conditional["candidateDecision"])
        self.assertEqual("indirect", conditional["evidenceStatus"])
        self.assertTrue(conditional["publishable"])
        unpublished_accepted = copy.deepcopy(data)
        accepted = next(row for row in unpublished_accepted["links"] if row["sourceAssertionId"] == "assert-relation-001")
        accepted["publishable"] = False
        self.assertEqual([], self.validate(unpublished_accepted))
        conditional["evidenceStatus"] = "direct"
        self.assert_issue(self.validate(data), "accepted-conditional decision must preserve conditional/indirect labels")

        data = copy.deepcopy(self.data)
        rejected = next(row for row in data["links"] if row["sourceAssertionId"] == "assert-relation-007")
        rejected.pop("decisionReason")
        self.assert_issue(self.validate(data), "lacks a valid candidate decision and reason")

    def test_coverage_states_are_scoped_and_not_assessed_is_distinct(self):
        data = copy.deepcopy(self.data)
        row = data["coverage"][6]
        self.assertEqual("not-assessed", row["deliveryStatus"]["status"])
        self.assertEqual("not-assessed", row["assessmentStatus"]["status"])
        self.assertTrue(row["reviewScope"]["corpusVersion"].startswith("sha256:"))
        self.assertEqual([], self.validate(data))
        row["reviewScope"]["corpusVersion"] = "sha256:stale"
        self.assert_issue(self.validate(data), "not bound to the reviewed corpus/version/scope")

        data = copy.deepcopy(self.data)
        data["coverage"][2]["reviewScope"]["assessmentDate"] = "2026-12-30"
        self.assert_issue(self.validate(data), "not bound to the reviewed corpus/version/scope")

    def test_used_coverage_states_and_not_applicable_reasons(self):
        data = copy.deepcopy(self.data)
        scope = data["coverage"][6]["reviewScope"]
        assertions = {row["id"]: row for row in data["sourceAssertions"]}
        sources = {row["id"]: row for row in data["sources"]}
        for topic, axis, expected in ((1, "materialAvailability", "available"), (5, "materialAvailability", "partial"), (7, "materialAvailability", "unavailable")):
            value = data["coverage"][topic - 1][axis]
            self.assertEqual([], validate_coverage_state(axis, value, data["coverage"][topic - 1]["reviewScope"], assertions, sources, topic))
        unknown = {"status": "unknown", "evidenceIds": [], "reason": "A reviewed source did not establish the value."}
        self.assertEqual([], validate_coverage_state("deliveryStatus", unknown, scope, assertions, sources, 7))
        not_applicable = {"status": "not-applicable", "evidenceIds": [], "reason": "The assessment axis does not apply to this scoped record."}
        self.assertEqual([], validate_coverage_state("assessmentStatus", not_applicable, scope, assertions, sources, 7))
        not_applicable.pop("reason")
        self.assertTrue(any("not-applicable requires a reason" in error for error in validate_coverage_state("assessmentStatus", not_applicable, scope, assertions, sources, 7)))
        unbounded = copy.deepcopy(data["coverage"][6]["reviewScope"])
        unbounded.pop("indexSection")
        self.assertTrue(any("absence finding requires a bounded reviewed scope" in error for error in validate_coverage_state("materialAvailability", data["coverage"][6]["materialAvailability"], unbounded, assertions, sources, 7)))

    def test_coverage_direct_status_rejects_unresolved_epistemic_assertion(self):
        data = copy.deepcopy(self.data)
        assertion = next(row for row in data["sourceAssertions"] if row["id"] == data["coverage"][0]["materialAvailability"]["sourceAssertionId"])
        assertion["epistemicType"] = "unresolved"
        errors = self.validate(data)
        self.assert_issue(errors, "non-direct/unresolved/missing coverage assertion")

    def test_relation_candidate_register_reconciles_exact_audit_rows_and_metadata(self):
        assertions = {row["id"]: row for row in self.data["sourceAssertions"]}
        sources = {row["id"]: row for row in self.data["sources"]}
        self.assertEqual([], validate_relation_candidate_register(self.root, assertions, sources))

    def test_relation_candidate_register_excludes_explicit_current_source_mismatch(self):
        assertions = {row["id"]: row for row in self.data["sourceAssertions"]}
        sources = {row["id"]: row for row in self.data["sources"]}
        errors = validate_relation_candidate_register(self.root, assertions, sources)
        self.assertEqual([], errors)
        register = json.loads((self.root / "ontology/relation_candidate_dispositions.json").read_text(encoding="utf-8"))
        self.assertEqual(484, len(register["candidates"]))
        self.assertNotIn("topic4_warehouse_practicum.html:20-R03", {row["auditRowId"] for row in register["candidates"]})

    def test_relation_candidate_eligibility_uses_status_not_locator_text(self):
        assertions = {row["id"]: row for row in self.data["sourceAssertions"]}
        sources = {row["id"]: row for row in self.data["sources"]}
        with tempfile.TemporaryDirectory() as temp_dir:
            temp_root = Path(temp_dir)
            (temp_root / "ontology").mkdir()
            shutil.copytree(self.root / "ontology/source_audit", temp_root / "ontology/source_audit")
            shutil.copy2(self.root / "ontology/relation_candidate_dispositions.json", temp_root / "ontology/relation_candidate_dispositions.json")
            audit_path = temp_root / "ontology/source_audit/html-11-20.md"
            text = audit_path.read_text(encoding="utf-8")
            self.assertEqual(1, text.count("| EXCLUDED/UNRESOLVED:"))
            text = text.replace("| EXCLUDED/UNRESOLVED:", "| Unresolved:")
            text = text.replace(
                "20-R03 | UNRESOLVED current-source mismatch:",
                "20-R03 | UNRESOLVED locator mismatch: current-source mismatch:",
                1,
            )
            self.assertIn("20-R03 | UNRESOLVED locator mismatch:", text)
            self.assertIn("| Unresolved: no current D/C/I/H source modality", text)
            audit_path.write_text(text, encoding="utf-8")
            errors = validate_relation_candidate_register(temp_root, assertions, sources)
        self.assert_issue(errors, "expectedSourceCounts do not match parsed eligible audit rows")

        with tempfile.TemporaryDirectory() as temp_dir:
            temp_root = Path(temp_dir)
            (temp_root / "ontology").mkdir()
            for name in ("source_audit",):
                (temp_root / "ontology" / name).symlink_to(self.root / "ontology" / name, target_is_directory=True)
            register = json.loads((self.root / "ontology/relation_candidate_dispositions.json").read_text(encoding="utf-8"))
            register["candidates"][0]["auditRowId"] = "lecture1_student_guide.html:999"
            (temp_root / "ontology/relation_candidate_dispositions.json").write_text(json.dumps(register), encoding="utf-8")
            self.assert_issue(validate_relation_candidate_register(temp_root, assertions, sources), "does not match an exact audited relation row")

    def test_relation_candidate_register_rejects_fabricated_row_fields_and_shifted_counts(self):
        assertions = {row["id"]: row for row in self.data["sourceAssertions"]}
        sources = {row["id"]: row for row in self.data["sources"]}
        with tempfile.TemporaryDirectory() as temp_dir:
            temp_root = Path(temp_dir)
            (temp_root / "ontology").mkdir()
            (temp_root / "ontology/source_audit").symlink_to(self.root / "ontology/source_audit", target_is_directory=True)
            original = json.loads((self.root / "ontology/relation_candidate_dispositions.json").read_text(encoding="utf-8"))

            def validate_register(mutator):
                register = copy.deepcopy(original)
                mutator(register)
                (temp_root / "ontology/relation_candidate_dispositions.json").write_text(json.dumps(register), encoding="utf-8")
                return validate_relation_candidate_register(temp_root, assertions, sources)

            for field, value in (("sourceLocator", "fabricated paragraph, row X"), ("candidateStatement", "fabricated claim"), ("sourceStatus", "H"), ("sourceDocument", "wrong.html")):
                with self.subTest(field=field):
                    errors = validate_register(lambda data: data["candidates"][0].update({field: value}))
                    self.assert_issue(errors, f"{field} does not match the source-audit row")

            errors = validate_register(lambda data: data["candidates"][0].update({"auditRowId": "lecture1_student_guide.html:999"}))
            self.assert_issue(errors, "does not match an exact audited relation row")

            def shift_counts(data):
                counts = data["inventoryMetadata"]["expectedSourceCounts"]
                counts["ontology/source_audit/html-01-10.md"] -= 1
                counts["ontology/source_audit/html-11-20.md"] += 1

            self.assert_issue(validate_register(shift_counts), "expectedSourceCounts do not match parsed eligible audit rows")

    def test_relation_candidate_accepted_assertion_needs_audited_locator_reference(self):
        assertions = {row["id"]: copy.deepcopy(row) for row in self.data["sourceAssertions"]}
        sources = {row["id"]: row for row in self.data["sources"]}
        register = json.loads((self.root / "ontology/relation_candidate_dispositions.json").read_text(encoding="utf-8"))
        candidate = next(row for row in register["candidates"] if row.get("ontologyAssertionId"))
        assertions[candidate["ontologyAssertionId"]]["locator"] = "fabricated section; audit: ontology/source_audit/html-01-10.md " + candidate["auditRowId"].rpartition(":")[2]
        with tempfile.TemporaryDirectory() as temp_dir:
            temp_root = Path(temp_dir)
            (temp_root / "ontology").mkdir()
            (temp_root / "ontology/source_audit").symlink_to(self.root / "ontology/source_audit", target_is_directory=True)
            (temp_root / "ontology/relation_candidate_dispositions.json").write_text(json.dumps(register), encoding="utf-8")
            self.assert_issue(validate_relation_candidate_register(temp_root, assertions, sources), "is not cited by its ontology assertion locator")

    def test_all_typed_assertion_targets_resolve_in_their_collections(self):
        data = copy.deepcopy(self.data)
        by_id = {row["id"]: row for row in data["sourceAssertions"]}
        method = data["methodPractices"][0]
        by_id[method["sourceAssertionId"]]["target"]["id"] = "missing-method"
        self.assert_issue(self.validate(data), "methodPractice method-001 assertion target does not resolve")
        data = copy.deepcopy(self.data)
        coverage_assertion = next(row for row in data["sourceAssertions"] if row["id"] == "assert-coverage-topic-1-materials")
        coverage_assertion["target"]["axis"] = "assessmentStatus"
        self.assert_issue(self.validate(data), "references coverage assertion 'assert-coverage-topic-1-materials' with a different target")

    def test_assertion_locator_must_stay_within_referenced_source_uri(self):
        data = copy.deepcopy(self.data)
        assertion = next(row for row in data["sourceAssertions"] if row["id"] == "assert-relation-001")
        assertion["sourceId"] = "source-022"
        assertion["sourceBasis"]["sourceId"] = "source-022"
        self.assert_issue(self.validate(data), "locator names a document outside source source-022")

        data = copy.deepcopy(self.data)
        assertion = data["sourceAssertions"][0]
        assertion["sourceBasis"]["uri"] = "topic5_finance_lecture.html"
        self.assert_issue(self.validate(data), "sourceBasis must retain its sourceId and locator")

    def test_term_definition_source_must_match_assertion_source_uri(self):
        data = copy.deepcopy(self.data)
        definition = data["terms"][0]["definitions"][0]
        definition["source"] = "topic5_finance_lecture.html"
        self.assert_issue(self.validate(data), "source differs from its assertion source URI")

    def test_coverage_paths_and_assertions_must_match_crosswalk_topic_scope(self):
        data = copy.deepcopy(self.data)
        scope = data["coverage"][2]["reviewScope"]
        self.assertEqual("index.html#topic-4", scope["indexSection"])
        self.assertIn("topic4_logistics_lecture.html", scope["sourcePaths"])
        self.assertNotIn("seminar1_toir_notes.html", scope["sourcePaths"])

        data = copy.deepcopy(self.data)
        data["coverage"][2]["reviewScope"]["sourcePaths"].append("seminar1_toir_notes.html")
        self.assert_issue(self.validate(data), "contains a path outside its mapped index topic")

        data = copy.deepcopy(self.data)
        data["coverage"][2]["reviewScope"]["sourcePaths"] = ["index.html"]
        self.assert_issue(self.validate(data), "available material scope requires topic-specific source paths")

        data = copy.deepcopy(self.data)
        assertion = next(row for row in data["sourceAssertions"] if row["id"] == "assert-coverage-topic-3-materials")
        assertion["locator"] = assertion["locator"].replace("topic-4", "topic-3", 1)
        assertion["sourceBasis"]["locator"] = assertion["locator"]
        self.assert_issue(self.validate(data), "locator does not match reviewScope.indexSection")

    def test_unreferenced_relation_assertion_target_endpoints_must_resolve(self):
        data = copy.deepcopy(self.data)
        candidate = copy.deepcopy(next(row for row in data["sourceAssertions"] if row["claimType"] == "relation"))
        candidate["id"] = "assert-unreferenced-dangling-relation"
        candidate["target"]["id"] = candidate["id"]
        candidate["target"]["to"] = {"type": "term", "id": "missing-term"}
        data["sourceAssertions"].append(candidate)
        data["meta"]["sourceAssertionCount"] = len(data["sourceAssertions"])
        self.assert_issue(
            self.validate(data),
            "source assertion assert-unreferenced-dangling-relation relation target has dangling/wrong-type to endpoint",
        )

    def test_coverage_source_paths_must_be_unique_manifest_paths(self):
        data = copy.deepcopy(self.data)
        paths = data["coverage"][0]["reviewScope"]["sourcePaths"]
        paths.append(paths[0])
        self.assert_issue(self.validate(data), "sourcePaths contains duplicate path")

        data = copy.deepcopy(self.data)
        data["coverage"][0]["reviewScope"]["sourcePaths"][0] = "../outside.html"
        self.assert_issue(self.validate(data), "sourcePaths contains a malformed path")

        data = copy.deepcopy(self.data)
        data["coverage"][0]["reviewScope"]["sourcePaths"][0] = "not-in-manifest.html"
        self.assert_issue(self.validate(data), "sourcePaths contains non-manifest path")

    def test_schema_version_rejects_incompatible_shape_and_unknown_enums(self):
        data = copy.deepcopy(self.data)
        data["meta"]["schemaVersion"] = "2.0"
        self.assert_issue(self.validate(data), "meta schema version must declare the 3.0 transition")
        data = copy.deepcopy(self.data)
        data["sourceAssertions"][0]["epistemicType"] = "fact"
        self.assert_issue(self.validate(data), "has invalid epistemicType")


if __name__ == "__main__":
    unittest.main()

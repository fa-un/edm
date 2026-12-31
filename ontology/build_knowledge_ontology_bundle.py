#!/usr/bin/env python3
"""Build the classic-script data bundle used by ontology/index.html."""

import json
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "ontology" / "knowledge_ontology.json"
TARGET = ROOT / "ontology" / "knowledge_ontology_data.js"


def coverage_date_matches_scope(scope: dict, assessment: dict) -> bool:
    """Bind scope dates only when the reviewed corpus date is documented."""
    if assessment.get("status") == "documented":
        expected_date = assessment.get("date")
    elif assessment.get("status") == "not-recorded":
        expected_date = None
    else:
        return False
    return scope.get("assessmentDate") == expected_date

data = json.loads(SOURCE.read_text(encoding="utf-8"))
if data.get("meta", {}).get("schemaVersion") != "3.0":
    raise SystemExit("Ontology builder requires schemaVersion 3.0.")
terms = data.get("terms", [])
term_ids = [term.get("id") for term in terms]
if not all(term_ids) or len(term_ids) != len(set(term_ids)):
    raise SystemExit("Ontology terms must have unique, non-empty ids.")
known_ids = set(term_ids)
definition_entries = [definition for term in terms for definition in term.get("definitions", [])]
explicit_definitions = sum(bool(definition.get("explicit")) for definition in definition_entries)
expected_counts = {
    "distinctConceptNodes": len(terms),
    "sourceDefinitionEntries": len(definition_entries),
    "explicitDefinitions": explicit_definitions,
}
for key, actual in expected_counts.items():
    if data.get("meta", {}).get(key) != actual:
        raise SystemExit(f"Ontology meta.{key} is stale: expected {actual}.")
source_ids = [source.get("id") for source in data.get("sources", [])]
assertions = data.get("sourceAssertions", [])
assertion_ids = [item.get("id") for item in assertions]
if len(source_ids) != len(set(source_ids)) or not all(source_ids):
    raise SystemExit("Ontology sources must have unique, non-empty ids.")
if len(assertion_ids) != len(set(assertion_ids)) or not all(assertion_ids):
    raise SystemExit("Ontology sourceAssertions must have unique, non-empty ids.")
known_sources = set(source_ids)
known_assertions = set(assertion_ids)
source_quality_types = {"primary-only", "secondary-only", "mixed", "not-assessed", "not-applicable"}
if set(data.get("meta", {}).get("sourceQualityVocabulary", [])) != source_quality_types:
    raise SystemExit("Ontology meta.sourceQualityVocabulary is invalid.")
if "unknown" in set(data.get("meta", {}).get("kindVocabulary", [])):
    raise SystemExit("Ontology kindVocabulary must not include unknown.")
if set(data.get("meta", {}).get("evidenceDirectnessVocabulary", [])) != {"direct", "indirect", "unknown", "not-applicable"}:
    raise SystemExit("Ontology meta.evidenceDirectnessVocabulary is invalid.")
for item in assertions:
    if item.get("sourceId") not in known_sources:
        raise SystemExit(f"Source assertion {item.get('id')} has a dangling source reference.")
    if not all(item.get(key) for key in ("claimType", "claimText", "locator", "modality", "evidenceStatus", "epistemicType", "target", "sourceBasis", "evidenceDirectness", "evidenceSufficiency", "polarityAssessment", "sourceQuality")):
        raise SystemExit(f"Source assertion {item.get('id')} is missing required claim/evidence/provenance fields.")
    if item.get("sourceQuality") not in source_quality_types or item.get("evidenceDirectness") not in {"direct", "indirect", "unknown", "not-applicable"}:
        raise SystemExit(f"Source assertion {item.get('id')} has invalid sourceQuality/evidenceDirectness.")
    basis = item.get("sourceBasis", {})
    source = next((row for row in data.get("sources", []) if row.get("id") == item.get("sourceId")), {})
    if basis.get("sourceId") != item.get("sourceId") or basis.get("locator") != item.get("locator") or basis.get("uri") != source.get("uri"):
        raise SystemExit(f"Source assertion {item.get('id')} has mismatched source basis.")
    if item.get("polarityAssessment") == "assessed" and item.get("claimPolarity") not in {"positive", "negative"}:
        raise SystemExit(f"Source assertion {item.get('id')} has invalid assessed polarity.")
    if item.get("polarityAssessment") == "not-assessed" and "claimPolarity" in item:
        raise SystemExit(f"Source assertion {item.get('id')} must omit unassessed polarity.")
for term in terms:
    for definition in term.get("definitions", []) + term.get("legacyDefinitions", []):
        assertion_id = definition.get("assertionId")
        if assertion_id not in known_assertions:
            raise SystemExit(f"Term {term.get('id')} definition references unknown assertion {assertion_id}.")
        if definition.get("publishable") and not next(x for x in assertions if x["id"] == assertion_id).get("publishable"):
            raise SystemExit(f"Term {term.get('id')} publishes a non-publishable assertion.")
if set(source_ids) & (known_ids | set(assertion_ids)):
    raise SystemExit("Source, assertion, and term ID namespaces must be disjoint.")
if set(assertion_ids) & known_ids:
    raise SystemExit("Source assertion and term ID namespaces must be disjoint.")
if data.get("meta", {}).get("methodPracticeCount") != len(data.get("methodPractices", [])):
    raise SystemExit("Ontology meta.methodPracticeCount is stale.")
method_statuses = set(data.get("meta", {}).get("methodPracticeVerificationStatuses", []))
candidate_types = set(data.get("meta", {}).get("candidateTypeVocabulary", []))
for method in data.get("methodPractices", []):
    assertion = next((row for row in assertions if row.get("id") == method.get("sourceAssertionId")), None)
    if not assertion or assertion.get("claimType") != "method_practice":
        raise SystemExit(f"Method/practice {method.get('id')} has no method_practice assertion.")
    if method.get("locator") != assertion.get("locator") or method.get("verificationStatus") not in method_statuses or method.get("candidateType") not in candidate_types:
        raise SystemExit(f"Method/practice {method.get('id')} has an invalid locator/status.")
relation_types = {row if isinstance(row, str) else row.get("id") for row in data.get("meta", {}).get("relationTypes", [])}
for term in terms:
    if term.get("kind") == "unknown" or term.get("kind") not in set(data.get("meta", {}).get("kindVocabulary", [])):
        raise SystemExit(f"Term {term.get('id')} has invalid kind.")
    if term.get("classificationStatus") == "classified" and term.get("entityLevel") not in {"class", "instance"}:
        raise SystemExit(f"Term {term.get('id')} has invalid entityLevel.")
    if term.get("classificationStatus") == "unresolved" and "entityLevel" in term:
        raise SystemExit(f"Unresolved term {term.get('id')} must omit entityLevel.")
    if term.get("classificationStatus") not in {"classified", "unresolved"}:
        raise SystemExit(f"Term {term.get('id')} has invalid classificationStatus.")
    if not isinstance(term.get("rpdTopics"), list) or any(topic not in range(1, 8) for topic in term["rpdTopics"]):
        raise SystemExit(f"Term {term.get('id')} has invalid RPD topic references.")
if data.get("meta", {}).get("sourceRecordCount") != len(source_ids):
    raise SystemExit("Ontology meta.sourceRecordCount is stale.")
if data.get("meta", {}).get("sourceAssertionCount") != len(assertion_ids):
    raise SystemExit("Ontology meta.sourceAssertionCount is stale.")
seen_relations = set()
for index, link in enumerate(data.get("links", []), start=1):
    if link.get("from") == link.get("to"):
        raise SystemExit(f"Ontology relation {index} is a self-link.")
    relation_key = (link.get("from"), link.get("to"), link.get("relationType"))
    if relation_key in seen_relations:
        raise SystemExit(f"Ontology relation {index} duplicates a typed relation.")
    seen_relations.add(relation_key)
    assertion_id = link.get("sourceAssertionId")
    assertion = next((row for row in assertions if row.get("id") == assertion_id), None)
    if not assertion or assertion.get("claimType") != "relation":
        raise SystemExit(f"Ontology relation {index} has no relation source assertion.")
    if assertion.get("evidenceStatus") != link.get("evidenceStatus"):
        raise SystemExit(f"Ontology relation {index} evidence status differs from its assertion.")
    if link.get("relationType") not in relation_types:
        raise SystemExit(f"Ontology relation {index} has an unknown relation type.")
    if link.get("direction") != "source_to_target":
        raise SystemExit(f"Ontology relation {index} has invalid direction.")
    if link.get("candidateDecision") not in {"accepted-source-stated", "accepted-conditional", "not-published"} or not link.get("decisionReason"):
        raise SystemExit(f"Ontology relation {index} lacks a candidate decision/reason.")
    if type(link.get("publishable")) is not bool:
        raise SystemExit(f"Ontology relation {index} must state publishable independently as a boolean.")
    if link.get("publishable") and assertion.get("publishable") is not True:
        raise SystemExit(f"Ontology relation {index} cannot publish an assertion without assertion-level permission.")
    if link.get("publishable") and assertion.get("epistemicType") in {"hypothesis", "unresolved"}:
        raise SystemExit(f"Ontology relation {index} cannot publish a hypothesis/unresolved assertion.")
for index, link in enumerate(data.get("links", []), start=1):
    missing = {link.get("from"), link.get("to")} - known_ids
    if missing:
        raise SystemExit(f"Ontology link {index} references unknown term ids: {', '.join(sorted(missing))}")
for index, link in enumerate(data.get("elementLinks", []), start=1):
    source = link.get("from", {})
    target = link.get("to", {})
    if source.get("type") != "term" or source.get("id") not in known_ids:
        raise SystemExit(f"Element link {index} references unknown/wrong-type term source.")
    target_ids = {item.get("id") for key in ("actions", "functions") for item in data.get(key, [])}
    if target.get("type") not in {"action", "function"} or target.get("id") not in target_ids:
        raise SystemExit(f"Element link {index} references unknown/wrong-type action/function target.")
    assertion = next((row for row in assertions if row.get("id") == link.get("sourceAssertionId")), None)
    if not assertion or assertion.get("claimType") != "relation":
        raise SystemExit(f"Element link {index} has no relation source assertion.")
for row in data.get("coverage", []):
    for axis in ("materialAvailability", "deliveryStatus", "assessmentStatus"):
        status = row.get(axis, {})
        if status.get("status") in {"not-assessed", "not-applicable"}:
            if status.get("sourceAssertionId") or status.get("evidenceIds") or not status.get("reason"):
                raise SystemExit(f"Coverage state requires a reason and no evidence at topic {row.get('rpdTopicId')} {axis}.")
    scope = row.get("reviewScope", {})
    review = data.get("meta", {}).get("sourceCorpusReview", {})
    assessment = review.get("assessmentDate", {})
    if (
        scope.get("manifest") != review.get("manifest")
        or scope.get("corpusVersion") != review.get("version")
        or not coverage_date_matches_scope(scope, assessment)
    ):
        raise SystemExit(f"Coverage topic {row.get('rpdTopicId')} is not bound to the reviewed corpus snapshot.")
review_date = data.get("meta", {}).get("sourceCorpusReview", {}).get("assessmentDate", {})
if review_date.get("status") not in {"documented", "not-recorded"}:
    raise SystemExit("Ontology sourceCorpusReview assessmentDate has an invalid status.")
if review_date.get("status") == "not-recorded" and (review_date.get("date") is not None or not review_date.get("reason")):
    raise SystemExit("Ontology sourceCorpusReview not-recorded assessmentDate needs a reason and no date.")
if review_date.get("status") == "documented":
    value = review_date.get("date")
    try:
        parsed_date = date.fromisoformat(value) if isinstance(value, str) else None
    except ValueError:
        parsed_date = None
    if not parsed_date or parsed_date.isoformat() != value or not isinstance(review_date.get("provenance"), str) or not review_date["provenance"].strip():
        raise SystemExit("Ontology sourceCorpusReview documented assessmentDate needs an ISO date and provenance.")
payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
TARGET.write_text(
    "// Generated from ontology/knowledge_ontology.json. Do not edit by hand.\n"
    f"window.KNOWLEDGE_ONTOLOGY_DATA = {payload};\n",
    encoding="utf-8",
)

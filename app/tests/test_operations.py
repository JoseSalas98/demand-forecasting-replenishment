from app.domain.operations import OperationsService
from app.infrastructure.artifacts import ArtifactRegistry


def service(tmp_path):
    return OperationsService(ArtifactRegistry(tmp_path))


def test_demo_overview_is_explicit_and_matches_spec(tmp_path):
    result = service(tmp_path).overview()
    assert result["source"] == "demo"
    assert result["items"] == 517
    assert result["wrmsse"]["catboost"] == 0.495
    assert result["excess_reduction_usd"] == 3_280_000


def test_item_filters_keep_review_count_and_segments(tmp_path):
    result = service(tmp_path).items(review=True)
    assert result["total"] == 22
    assert all(item["review"] for item in result["items"])
    assert service(tmp_path).items(cell="AZ")["total"] > 0


def test_impact_clamps_to_contract_range(tmp_path):
    result = service(tmp_path).impact(9)
    assert result["selected"]["z"] == 3.0
    assert len(result["points"]) == 17

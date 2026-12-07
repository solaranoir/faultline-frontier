"""Stage 2, Keep the ledger: claims in SQLite, one owner per plot, safe retries."""

from fastapi.testclient import TestClient
from support_frontier import claim_rows, plot_is_unique


def test_ledger_keeps_claims(land_office, client, file_claim, db_path):
    assert file_claim("Ada Byrne", 7).status_code == 201
    # The office closes for the night and opens again: a new app, the same ledger.
    with TestClient(land_office.app) as reopened:
        response = reopened.get("/claims/7")
    assert response.status_code == 200, (
        f"After the office reopened, plot 7 answered {response.status_code}: "
        "the claim was kept in memory, not in the ledger."
    )
    assert response.json().get("prospector") == "Ada Byrne"
    rows = claim_rows(db_path, 7)
    assert rows == ["Ada Byrne"], (
        f"The claims table should hold Ada Byrne's claim on plot 7; it holds {rows}."
    )


def test_ledger_one_owner_per_plot(client, file_claim, db_path):
    assert file_claim("Ada Byrne", 7).status_code == 201
    second = file_claim("Bill Dunn", 7)
    assert second.status_code == 409, (
        f"Bill Dunn filed for plot 7, which Ada Byrne already holds, and got {second.status_code}; "
        "a taken plot answers 409."
    )
    assert client.get("/claims/7").json().get("prospector") == "Ada Byrne", (
        "Plot 7 changed hands after a refused filing."
    )
    assert plot_is_unique(db_path), (
        "Your code refuses a second owner, but the database would accept one: "
        "give the claims table's plot column a UNIQUE constraint (or make it the primary key)."
    )


def test_ledger_retry_is_idempotent(client, file_claim, db_path):
    first = file_claim("Ada Byrne", 7, key="filing-ada-7")
    retry = file_claim("Ada Byrne", 7, key="filing-ada-7")
    assert retry.status_code == first.status_code == 201, (
        f"A retried filing answered {retry.status_code} after the original answered "
        f"{first.status_code}; a retry gets the same answer as the original (201)."
    )
    assert retry.json() == first.json(), (
        f"A retry should return the original claim, unchanged; it returned {retry.json()} "
        f"instead of {first.json()}."
    )
    assert claim_rows(db_path, 7) == ["Ada Byrne"], (
        f"After one filing and its retry the ledger holds {claim_rows(db_path, 7)} for plot 7."
    )


def test_ledger_key_reused_for_another_plot(client, file_claim):
    assert file_claim("Ada Byrne", 7, key="filing-ada").status_code == 201
    reused = file_claim("Ada Byrne", 8, key="filing-ada")
    assert reused.status_code == 409, (
        f"The key used for plot 7 was sent again for plot 8 and got {reused.status_code}: "
        "a key belongs to one filing, so a different filing with it answers 409."
    )
    assert client.get("/claims/8").status_code == 404, "Plot 8 was filed with a reused key."

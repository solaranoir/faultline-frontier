"""Stage 1, Open the office: file a claim and look one up, with honest status codes."""


def test_office_files_a_claim(file_claim):
    response = file_claim("Ada Byrne", 7)
    assert response.status_code == 201, (
        f"Filing a claim on plot 7 answered {response.status_code}; a new claim answers 201."
    )
    body = response.json()
    assert body.get("prospector") == "Ada Byrne" and body.get("plot") == 7, (
        f"The new claim should name its prospector and plot; it was {body}."
    )


def test_office_looks_up_a_claim(client, file_claim):
    file_claim("Ada Byrne", 7)
    response = client.get("/claims/7")
    assert response.status_code == 200, (
        f"Looking up claimed plot 7 answered {response.status_code}, not 200."
    )
    assert response.json().get("prospector") == "Ada Byrne", (
        f"Plot 7 was claimed by Ada Byrne, but the lookup said {response.json()}."
    )


def test_office_rejects_a_bad_filing(client, file_claim):
    for prospector, plot, what in [
        ("", 3, "an empty name"),
        ("Ada Byrne", 0, "plot 0"),
        ("Ada Byrne", -2, "a negative plot"),
        (None, 3, "no name"),
        ("Ada Byrne", "three", "a plot that isn't a number"),
    ]:
        response = file_claim(prospector, plot)
        assert response.status_code == 422, (
            f"A filing with {what} answered {response.status_code}; it should be refused with 422."
        )
    assert client.get("/claims/3").status_code == 404, (
        "A refused filing for plot 3 was recorded anyway."
    )


def test_office_unknown_plot_is_404(client, file_claim):
    file_claim("Ada Byrne", 7)
    # A 404 only means something from an office that answers for claimed plots.
    assert client.get("/claims/7").status_code == 200, (
        "Looking up claimed plot 7 should answer 200 before an unclaimed plot can answer 404."
    )
    response = client.get("/claims/8")
    assert response.status_code == 404, (
        f"Nobody holds plot 8, but looking it up answered {response.status_code}, not 404."
    )

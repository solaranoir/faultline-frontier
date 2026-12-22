import sqlite3


def handle_observation_received(conn: sqlite3.Connection, event: dict) -> str:
    with conn:  # marker, business identity and tally commit together
        marked = conn.execute(
            "INSERT INTO processed_events (event_id, observation_id, outcome) "
            "VALUES (?, ?, 'applied') ON CONFLICT (event_id) DO NOTHING",
            (event["event_id"], event["observation_id"]),
        )
        if marked.rowcount == 0:
            return "duplicate"  # this delivery was already handled
        counted = conn.execute(
            "INSERT INTO counted_observations (observation_id) VALUES (?) "
            "ON CONFLICT (observation_id) DO NOTHING",
            (event["observation_id"],),
        )
        if counted.rowcount == 0:  # a new event for an operation already done
            conn.execute(
                "UPDATE processed_events SET outcome = 'already_counted' WHERE event_id = ?",
                (event["event_id"],),
            )
            return "already_counted"
        conn.execute(
            "INSERT INTO station_tallies (station, observations) VALUES (?, 1) "
            "ON CONFLICT (station) DO UPDATE SET observations = observations + 1",
            (event["station"],),
        )
    return "applied"

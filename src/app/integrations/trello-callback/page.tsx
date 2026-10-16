"use client";
import { useEffect } from "react";

/** Trello returns the token in the URL fragment (never sent to servers). Forward it once to our callback. */
export default function TrelloCallback() {
  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get("token");
    const state = new URLSearchParams(location.search).get("state");
    if (token && state) location.replace(`/api/integrations/trello/callback?state=${encodeURIComponent(state)}&token=${encodeURIComponent(token)}`);
    else location.replace("/integrations?error=trello_no_token");
  }, []);
  return <p className="p-8 text-sm text-muted-foreground">Connecting Trello…</p>;
}

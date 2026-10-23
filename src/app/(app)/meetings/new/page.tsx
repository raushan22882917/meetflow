import { redirect } from "next/navigation";

// Adding a meeting now happens on the Calendar page; old links and bookmarks land there.
export default function NewMeeting() {
  redirect("/calendar?add=past");
}

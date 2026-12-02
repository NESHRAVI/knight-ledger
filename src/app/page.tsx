import { redirect } from "next/navigation";

/** Old Keep home → War room. */
export default function RootRedirect() {
  redirect("/war-room");
}

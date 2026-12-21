import { redirect } from "next/navigation";

// Photos and video are now captured on one screen (batch 25).
export default function PostVideoPage() {
  redirect("/post/photos");
}

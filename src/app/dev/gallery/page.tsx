import { notFound } from "next/navigation";
import Gallery from "./Gallery";

export default function Page() {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DEV_PAGES !== "1") notFound();
  return <Gallery />;
}

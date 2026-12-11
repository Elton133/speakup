import type { Metadata } from "next";
import { Dashboard } from "./dashboard";
import "../account.css";
import "./admin.css";

export const metadata: Metadata = { title: "Staff", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <Dashboard />;
}

import { redirect } from "next/navigation";

/** /question always means today's question. */
export default function QuestionIndex() {
  redirect("/question/today");
}

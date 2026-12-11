import { useLocalSearchParams } from "expo-router";
import { useKidsToday } from "@/api/ages";
import { KidsMissing } from "@/components/kids/missing";
import { QuizPlayer } from "@/components/kids/quiz";

export default function KidsQuizScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useKidsToday();
  const quiz = data?.quiz.id === id ? data.quiz : null;
  if (!data || !quiz) return <KidsMissing loading={!data} />;
  return <QuizPlayer quiz={quiz} alreadyDone={data.completed.includes(quiz.id)} />;
}

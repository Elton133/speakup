import { useLocalSearchParams } from "expo-router";
import { useKidsToday } from "@/api/ages";
import { InfographicPlayer } from "@/components/kids/infographic-player";
import { KidsMissing } from "@/components/kids/missing";

export default function KidsInfographicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useKidsToday();
  const info = data?.infographic.id === id ? data.infographic : null;
  if (!data || !info) return <KidsMissing loading={!data} />;
  return <InfographicPlayer info={info} alreadyDone={data.completed.includes(info.id)} />;
}

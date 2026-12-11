import { useLocalSearchParams } from "expo-router";
import { useKidsToday } from "@/api/ages";
import { KidsMissing } from "@/components/kids/missing";
import { StoryViewer } from "@/components/kids/story-viewer";

export default function KidsStoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useKidsToday();
  const story = data?.story.id === id ? data.story : null;
  if (!data || !story) return <KidsMissing loading={!data} />;
  return <StoryViewer story={story} alreadyDone={data.completed.includes(story.id)} />;
}

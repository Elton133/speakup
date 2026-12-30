import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Bookmark02Icon,
  BubbleChatIcon,
  Cancel01Icon,
  Chatting01Icon,
  DiscoverCircleIcon,
  FavouriteIcon,
  Flag02Icon,
  Home03Icon,
  Image01Icon,
  InformationCircleIcon,
  Menu01Icon,
  MoreHorizontalIcon,
  Notification01Icon,
  Search01Icon,
  SentIcon,
  SparklesIcon,
  Tick02Icon,
  UserIcon as HugeUserIcon,
  UserGroup03Icon,
  UserMultipleIcon,
  ViewOffSlashIcon,
  VolumeHighIcon,
  VolumeOffIcon,
  Mic01Icon,
  MicOff01Icon,
  Camera01Icon,
  StickerIcon,
  LockIcon,
  GlobeIcon,
  Radio01Icon,
  PlayIcon,
  PauseIcon,
  SmileIcon,
  Settings01Icon,
  Delete02Icon,
  Copy01Icon,
  ArrowTurnBackwardIcon,
  Link01Icon,
  Location01Icon,
  CheckmarkBadge01Icon,
  WavingHand01Icon,
  Share08Icon,
  Video01Icon,
  AudioWaveformIcon,
  UserAdd01Icon,
  Logout01Icon,
  StopIcon,
} from "@hugeicons/core-free-icons";

/**
 * The web app's icons: Hugeicons, the same set the phone app uses. `filled`
 * fills closed shapes (a liked heart, a saved bookmark).
 */
type P = { size?: number; filled?: boolean; className?: string; strokeWidth?: number };

function make(icon: IconSvgElement) {
  function Icon({ size = 24, filled, className, strokeWidth = 1.7 }: P) {
    return (
      <HugeiconsIcon
        icon={icon}
        size={size}
        color="currentColor"
        strokeWidth={strokeWidth}
        className={className}
        aria-hidden="true"
        {...(filled ? { fill: "currentColor" } : {})}
      />
    );
  }
  return Icon;
}

export const HomeIcon = make(Home03Icon);
export const CompassIcon = make(DiscoverCircleIcon);
export const UsersIcon = make(UserMultipleIcon);
export const ForumIcon = make(Chatting01Icon);
export const CircleIcon = make(UserGroup03Icon);
export const PlusIcon = make(Add01Icon);
export const BellIcon = make(Notification01Icon);
export const UserIcon = make(HugeUserIcon);
export const MenuIcon = make(Menu01Icon);
export const SearchIcon = make(Search01Icon);
export const HeartIcon = make(FavouriteIcon);
export const CommentIcon = make(BubbleChatIcon);
export const BookmarkIcon = make(Bookmark02Icon);
export const ShareIcon = make(SentIcon);
export const MoreIcon = make(MoreHorizontalIcon);
export const ChevronUpIcon = make(ArrowUp01Icon);
export const ChevronDownIcon = make(ArrowDown01Icon);
export const ChevronLeftIcon = make(ArrowLeft01Icon);
export const ChevronRightIcon = make(ArrowRight01Icon);
export const CloseIcon = make(Cancel01Icon);
export const VolumeIcon = make(VolumeHighIcon);
export const MuteIcon = make(VolumeOffIcon);
export const ImageIcon = make(Image01Icon);
export const FlagIcon = make(Flag02Icon);
export const EyeOffIcon = make(ViewOffSlashIcon);
export const SparkIcon = make(SparklesIcon);
export const InfoIcon = make(InformationCircleIcon);
export const CheckIcon = make(Tick02Icon);

export const MicIcon = make(Mic01Icon);
export const MicOffIcon = make(MicOff01Icon);
export const CameraIcon = make(Camera01Icon);
export const StickerGlyph = make(StickerIcon);
export const LockGlyph = make(LockIcon);
export const GlobeGlyph = make(GlobeIcon);
export const LiveIcon = make(Radio01Icon);
export const PlayGlyph = make(PlayIcon);
export const PauseGlyph = make(PauseIcon);
export const SmileGlyph = make(SmileIcon);
export const SettingsIcon = make(Settings01Icon);
export const TrashIcon = make(Delete02Icon);
export const CopyIcon = make(Copy01Icon);
export const ReplyIcon = make(ArrowTurnBackwardIcon);
export const LinkIcon = make(Link01Icon);
export const LocationIcon = make(Location01Icon);
export const OfficialGlyph = make(CheckmarkBadge01Icon);
export const HandIcon = make(WavingHand01Icon);
export const ShareOutIcon = make(Share08Icon);
export const VideoIcon = make(Video01Icon);
export const WaveIcon = make(AudioWaveformIcon);
export const UserAddIcon = make(UserAdd01Icon);
export const LeaveIcon = make(Logout01Icon);
export const StopGlyph = make(StopIcon);

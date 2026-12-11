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

// Shared feature list for the Explore section - used both by the Explore
// screen's card grid (ExploreClient) and by the left sidebar of every page
// nested under /explore (e.g. /explore/games), which should show this
// Explore-specific nav instead of the main forum sidebar.
import { ArrowLeft } from "lucide-react";
import { message } from "antd";
import HomeOutline from "react-ionicons/lib/HomeOutline";
import Home from "react-ionicons/lib/Home";
import BookOutline from "react-ionicons/lib/BookOutline";
import Book from "react-ionicons/lib/Book";
import SearchOutline from "react-ionicons/lib/SearchOutline";
import Search from "react-ionicons/lib/Search";
import MapOutline from "react-ionicons/lib/MapOutline";
import Map from "react-ionicons/lib/Map";
import TimeOutline from "react-ionicons/lib/TimeOutline";
import Time from "react-ionicons/lib/Time";
import PrintOutline from "react-ionicons/lib/PrintOutline";
import Print from "react-ionicons/lib/Print";
import HelpCircle from "react-ionicons/lib/HelpCircle";
import GameControllerOutline from "react-ionicons/lib/GameControllerOutline";
import GameController from "react-ionicons/lib/GameController";
import TrophyOutline from "react-ionicons/lib/TrophyOutline";
import Trophy from "react-ionicons/lib/Trophy";
import PeopleOutline from "react-ionicons/lib/PeopleOutline";
import People from "react-ionicons/lib/People";
import Location from "react-ionicons/lib/Location";
import Help from "react-ionicons/lib/Help";
import DocumentTextOutline from "react-ionicons/lib/DocumentTextOutline";
import CalendarOutline from "react-ionicons/lib/CalendarOutline";
import BusinessOutline from "react-ionicons/lib/BusinessOutline";
import BulbOutline from "react-ionicons/lib/BulbOutline";
import MailOutline from "react-ionicons/lib/MailOutline";
import Mail from "react-ionicons/lib/Mail";
import HeartOutline from "react-ionicons/lib/HeartOutline";

// Visual theme for each card on the Explore screen (mirrors the mobile app).
const theme = (color, lightBg, lightBorder, darkBg, darkBorder) => ({
  color,
  lightBg,
  lightBorder,
  darkBg,
  darkBorder,
});

export const EXPLORE_FEATURES = [
  {
    icon: HomeOutline,
    sidebarIcon: Home,
    title: "Trang chủ",
    key: "home",
    href: "/explore",
  },
  {
    icon: MailOutline,
    sidebarIcon: Mail,
    title: "CBH Confession",
    key: "confession",
    description: "Gửi tâm sự ẩn danh lên fanpage CBH Youth Online",
    badgeIcon: Mail,
    watermarkIcon: HeartOutline,
    theme: theme("#E11D48", "#FFF1F2", "#FFE4E6", "#2B121B", "#4A1D2D"),
    href: "/confession",
  },
  {
    icon: BookOutline,
    sidebarIcon: Book,
    title: "Chợ tài liệu",
    key: "study",
    description: "Tài liệu học tập, đề thi, sách và nhiều hơn nữa",
    badgeIcon: Book,
    watermarkIcon: BookOutline,
    theme: theme("#22C55E", "#F0FAF2", "#D8F3DC", "#12251A", "#1B3C29"),
    href: "/explore/study-materials",
  },
  {
    icon: SearchOutline,
    sidebarIcon: Search,
    title: "Tra cứu điểm thi",
    key: "grades",
    description: "Tra cứu điểm thi nhanh chóng, chính xác",
    badgeIcon: Search,
    watermarkIcon: DocumentTextOutline,
    theme: theme("#3B82F6", "#EFF6FF", "#DBEAFE", "#112038", "#193155"),
    href: "/explore/lookup",
  },
  {
    icon: TimeOutline,
    sidebarIcon: Time,
    title: "Thời khóa biểu",
    key: "timetable",
    description: "Giờ vào lớp, tiết hiện tại và tiết kế tiếp",
    badgeIcon: Time,
    watermarkIcon: CalendarOutline,
    theme: theme("#0EA5E9", "#F0F9FF", "#E0F2FE", "#0F2230", "#16384D"),
    href: "/explore/timetable",
  },
  {
    icon: MapOutline,
    sidebarIcon: Map,
    title: "Tìm trường ĐH-CĐ",
    key: "universities",
    description: "Khám phá các trường Đại học, Cao đẳng",
    badgeIcon: Location,
    watermarkIcon: BusinessOutline,
    theme: theme("#F59E0B", "#FFFBEB", "#FEF3C7", "#282011", "#3E3117"),
    href: "/explore/universities",
  },
  {
    icon: PrintOutline,
    sidebarIcon: Print,
    title: "In ấn tài liệu",
    key: "print",
    description: "In tài liệu, bài tập, đề thi... tiện lợi",
    badgeIcon: Print,
    watermarkIcon: PrintOutline,
    theme: theme("#8B5CF6", "#F5F3FF", "#EDE9FE", "#201833", "#332552"),
    href: "/explore/print-requests",
  },
  {
    icon: HelpCircle,
    sidebarIcon: HelpCircle,
    title: "Đố vui",
    key: "quiz",
    description: "Thử thách kiến thức, nhận quà hấp dẫn",
    badgeIcon: Help,
    watermarkIcon: BulbOutline,
    theme: theme("#EC4899", "#FDF2F8", "#FCE7F3", "#291522", "#411D35"),
    href: "/explore/quiz",
  },
  {
    icon: GameControllerOutline,
    sidebarIcon: GameController,
    title: "Game",
    key: "game",
    description: "Giải trí, thư giãn sau giờ học",
    badgeIcon: GameController,
    watermarkIcon: GameControllerOutline,
    theme: theme("#10B981", "#ECFDF5", "#D1FAE5", "#10261E", "#173D2F"),
    href: "/explore/games",
  },
  {
    icon: TrophyOutline,
    sidebarIcon: Trophy,
    title: "Xếp hạng thành viên",
    key: "ranking",
    description: "Bảng xếp hạng thành viên tích cực nhất",
    badgeIcon: Trophy,
    watermarkIcon: TrophyOutline,
    theme: theme("#EAB308", "#FEFCE8", "#FEF9C3", "#28240F", "#3F3815"),
    href: "/explore/ranking",
  },
  {
    icon: PeopleOutline,
    sidebarIcon: People,
    title: "Xếp hạng lớp",
    key: "class-ranking",
    description: "Thi đua giữa các lớp trong trường",
    badgeIcon: People,
    watermarkIcon: PeopleOutline,
    theme: theme("#F43F5E", "#FFF1F2", "#FFE4E6", "#2A1418", "#451C24"),
    href: "#",
  },
];

// Shared left-sidebar items for /explore and every page nested under it.
export function getExploreSidebarItems() {
  return [
    {
      key: "back-to-forum",
      href: "/",
      label: "Quay lại diễn đàn",
      Icon: ArrowLeft,
      isExternal: false,
    },
    { type: "divider" },
    ...EXPLORE_FEATURES.map((feature) => ({
      key: feature.key,
      href: feature.href,
      label: feature.title,
      Icon: feature.sidebarIcon,
      isExternal: false,
      onClick:
        feature.href === "#"
          ? (e) => {
              e.preventDefault();
              message.info("Chức năng đang phát triển");
            }
          : undefined,
    })),
  ];
}

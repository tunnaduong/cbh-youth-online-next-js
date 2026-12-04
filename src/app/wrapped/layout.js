import { Unbounded } from "next/font/google";

const unbounded = Unbounded({
  subsets: ["latin", "vietnamese"],
  weight: ["700", "800", "900"],
  display: "swap",
  variable: "--font-unbounded",
});

export default function WrappedLayout({ children }) {
  return (
    <div
      className={`${unbounded.variable} min-h-[100dvh] bg-[#07070a] text-white antialiased selection:bg-emerald-400/30`}
    >
      {children}
    </div>
  );
}

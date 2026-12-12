import type { ReactNode } from "react";
import "@fontsource-variable/cormorant-garamond/index.css";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/600.css";
import "@fontsource/mukta/700.css";
import "./style.css";
import "./prototype.css";

export const metadata = { title: "BHASHA", description: "Learn India, one language at a time." };
export const viewport = {width:"device-width", initialScale:1, viewportFit:"cover", themeColor:"#FBF6EA"};
export default function Layout({children}: {children: ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}


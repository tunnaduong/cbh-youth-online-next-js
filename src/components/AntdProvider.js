"use client";

import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { ConfigProvider, theme as antdTheme, unstableSetRender } from "antd";
import { useTheme } from "@/contexts/themeContext";
import viVN from "antd/locale/vi_VN";

// Ant Design v5 static methods (message.*, notification.*, Modal.confirm) use
// ReactDOM.render by default, which was removed in React 19. Register the
// React 19 createRoot adapter once on the client so toasts/modals render.
if (typeof window !== "undefined") {
  unstableSetRender((node, container) => {
    container._reactRoot ||= createRoot(container);
    const root = container._reactRoot;
    root.render(node);
    return async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      root.unmount();
    };
  });
}

export default function AntdProvider({ children }) {
  // The resolved theme, not the setting: with "auto" on a dark system the page
  // is dark, and antd controls (modals, inputs, pickers) have to follow.
  const { resolvedTheme: theme } = useTheme();

  const configProviderProps = {
    locale: viVN,
    theme: {
      token: {
        fontFamily: "Inter, sans-serif",
        colorPrimary: "#319527",
        controlHeight: 40,
      },
      components: {
        Input: {
          colorBgContainer: "transparent",
          colorBorder: theme === "dark" ? "#737373" : "#e5e7eb",
          colorTextPlaceholder: "#888",
        },
        Checkbox: {
          colorBgContainer: "transparent",
          colorBorder: theme === "dark" ? "#737373" : "#e5e7eb",
        },
        Button: {
          defaultBg: theme === "dark" ? "#3C3C3C" : "#ffffff", // dark = gray-800, light = white
          colorPrimary: "#319527",
          colorPrimaryHover: "#40b235",
          colorPrimaryActive: "#287421",
          defaultShadow: "none", // bỏ bóng dưới
          primaryShadow: "none", // nếu dùng primary
          defaultHoverBg: theme === "dark" ? "#414642" : "#EBFFF5",
        },
        Modal: {
          colorBgElevated: theme === "dark" ? "#3c3c3c" : "#ffffff",
        },
        Select: {
          colorBgContainer: "transparent",
          colorBorder: theme === "dark" ? "#737373" : "#e5e7eb",
        },
        Radio: {
          colorBgContainer: "transparent",
          colorBorder: theme === "dark" ? "#737373" : "#e5e7eb",
        },
        DatePicker: {
          colorBgContainer: "transparent",
          colorBorder: theme === "dark" ? "#737373" : "#e5e7eb",
        },
        ColorPicker: {
          colorBorder: theme === "dark" ? "#737373" : "#e5e7eb",
        },
      },
      algorithm:
        theme === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    },
  };

  // Modal.confirm() / message.*() render outside this tree, so they need the
  // theme handed to them separately.
  useEffect(() => {
    ConfigProvider.config({
      holderRender: (holderChildren) => (
        <ConfigProvider {...configProviderProps}>{holderChildren}</ConfigProvider>
      ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  return <ConfigProvider {...configProviderProps}>{children}</ConfigProvider>;
}

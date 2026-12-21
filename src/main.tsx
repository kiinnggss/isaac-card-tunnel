import { Component, StrictMode, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RootErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || "Unexpected rendering error." };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Portfolio render error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            background: "#000000",
            color: "#F5F2EB",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            textAlign: "center",
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}
        >
          <h1 style={{ fontSize: "24px", marginBottom: "12px" }}>Isaac Gbodimowo</h1>
          <p style={{ color: "#A8A29A", maxWidth: "38ch", marginBottom: "20px", fontSize: "14px" }}>
            The 3D gallery hit a browser graphics issue ({this.state.message}). Reloading in lightweight 2D mode usually fixes it.
          </p>
          <button
            type="button"
            onClick={() => {
              window.location.href = `${window.location.pathname}?renderer=2d`;
            }}
            style={{
              background: "#F5F2EB",
              color: "#000000",
              border: "none",
              borderRadius: "999px",
              padding: "10px 20px",
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            Open in 2D Gallery Mode
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>
);

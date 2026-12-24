import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { App } from "./app/App";

import { connectHostClient } from "./engine/hostClient";

void connectHostClient().then(host => {
  createRoot(document.getElementById("root")!).render(<App host={host} />);
});

import { MilkdownProvider } from "@milkdown/react";
import EditorShell from "./EditorShell";

export default function App() {
  return (
    <MilkdownProvider>
      <EditorShell />
    </MilkdownProvider>
  );
}

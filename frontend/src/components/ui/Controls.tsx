import {
  useState,
  useRef,
  useEffect,
  useId,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Eye, EyeOff, LoaderCircle, Moon, Sun, X } from "lucide-react";
import { useTheme } from "../../hooks/useTheme";
export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return <button type="button" className={"btn " + className} {...props} />;
}
export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button
      className="icon"
      onClick={toggle}
      aria-label={dark ? "Use light theme" : "Use dark theme"}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
export function Input(props: ComponentProps<"input">) {
  return <input className="field" {...props} />;
}
export function Select(props: ComponentProps<"select">) {
  return <select className="field" {...props} />;
}
export function PasswordInput(props: ComponentProps<"input">) {
  const [show, set] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} />
      <button
        type="button"
        className="icon absolute right-1 top-1"
        onClick={() => set(!show)}
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}
type Content = { children: ReactNode };
export function Card({ children }: Content) {
  return <div className="card">{children}</div>;
}
export function Badge({ children }: Content) {
  return <span className="badge">{children}</span>;
}
export function Alert({ children }: Content) {
  return (
    <div role="alert" className="border-l-4 border-red-500 p-4">
      {children}
    </div>
  );
}
export function LoadingSpinner() {
  return (
    <span role="status">
      <LoaderCircle className="motion-safe:animate-spin" />
      <span className="sr-only">Loading</span>
    </span>
  );
}
export function EmptyState({ children }: Content) {
  return <div className="p-8 text-center">{children}</div>;
}
export function ProgressBar({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return <progress aria-label={label} value={value} max={100} />;
}
export function Modal({
  title,
  children,
  close,
}: Content & { title: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="flex items-center justify-between mb-5">
        <h2 id={id}>{title}</h2>
        <button aria-label="Close" className="icon" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

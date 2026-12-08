import Logo from "./Logo";

export default function Splash() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-bg">
      <div className="flex flex-col items-center gap-4">
        <div className="animate-pulse">
          <Logo size={64} />
        </div>
        <div className="text-center">
          <div className="text-2xl font-bold tracking-tight">AmarMap</div>
          <div className="text-sm text-fg-3">আমার ম্যাপ · My map. My way.</div>
        </div>
      </div>
    </div>
  );
}

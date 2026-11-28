import SettingsNav from "@/features/settings/components/SettingsNav";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col gap-8 md:flex-row md:gap-10">
        <SettingsNav />
        <div className="min-w-0 flex-1">
          <div className="max-w-[760px]">{children}</div>
        </div>
      </div>
    </div>
  );
}

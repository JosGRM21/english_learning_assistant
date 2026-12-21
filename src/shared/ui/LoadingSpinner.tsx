export function LoadingSpinner({ label = 'Cargando...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3 text-[#4B5563] dark:text-[#94A3B8]">
      <div className="w-6 h-6 rounded-full border-2 border-[#E5E8EF] dark:border-[#252B3B] border-t-[#4F46E5] animate-spin" />
      <span className="text-[13px]">{label}</span>
    </div>
  );
}

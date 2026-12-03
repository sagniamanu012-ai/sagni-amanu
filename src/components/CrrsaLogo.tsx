interface CrrsaLogoProps {
  className?: string;
}

export function CrrsaLogo({ className = 'w-9 h-9' }: CrrsaLogoProps) {
  return (
    <img
      src="/assets/aistudio/images_7712f952.jfif"
      alt="CRRSA የሲቪል ምዝገባ እና የነዋሪነት አገልግሎት ኤጀንሲ ሎጎ"
      className={`rounded-lg object-cover select-none ${className}`}
    />
  );
}

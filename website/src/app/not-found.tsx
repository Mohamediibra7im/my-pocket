import Link from "next/link";
import "./globals.css";

// Only for paths outside any locale that can't be redirected (e.g. a missing file).
export default function GlobalNotFound() {
  return (
    <html lang="en" dir="ltr">
      <body className="grid min-h-dvh place-items-center bg-[#151311] p-6 text-center font-sans text-[#F3ECE2]">
        <div>
          <p className="text-6xl font-semibold">404</p>
          <p className="mt-3 text-[#9A8F82]">Page not found · الصفحة غير موجودة</p>
          <p className="mt-6 flex justify-center gap-4">
            <Link className="underline underline-offset-4" href="/en">
              Home
            </Link>
            <Link className="underline underline-offset-4" href="/ar">
              الرئيسية
            </Link>
          </p>
        </div>
      </body>
    </html>
  );
}

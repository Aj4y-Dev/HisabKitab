"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";

interface AvatarUploadProps {
  name: string;
  avatarUrl: string | null;
  onChange: (url: string | null) => void;
}

/**
 * Object URLs created here are never uploaded anywhere (mock-only), so
 * they're tracked in a ref and explicitly revoked on replace, remove, and
 * unmount to avoid leaking memory.
 */
export default function AvatarUpload({
  name,
  avatarUrl,
  onChange,
}: AvatarUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const lastBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (lastBlobUrlRef.current) {
        URL.revokeObjectURL(lastBlobUrlRef.current);
      }
    };
  }, []);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (lastBlobUrlRef.current) {
      URL.revokeObjectURL(lastBlobUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    lastBlobUrlRef.current = nextUrl;
    onChange(nextUrl);
    e.target.value = "";
  }

  function handleRemove() {
    if (lastBlobUrlRef.current) {
      URL.revokeObjectURL(lastBlobUrlRef.current);
      lastBlobUrlRef.current = null;
    }
    onChange(null);
  }

  return (
    <div className="flex items-center gap-4">
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt={`${name || "User"}'s avatar`}
          width={56}
          height={56}
          unoptimized
          className="h-14 w-14 shrink-0 rounded-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-secondary text-lg font-semibold text-secondary-foreground"
        >
          {(name || "U").charAt(0).toUpperCase()}
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
          Upload photo
        </Button>
        {avatarUrl && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRemove}
          >
            Remove
          </Button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileSelect}
          aria-label="Upload avatar photo"
        />
      </div>
    </div>
  );
}

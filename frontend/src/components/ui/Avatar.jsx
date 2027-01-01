import { forwardRef } from "react";

export const Avatar = forwardRef(function Avatar({
  src,
  alt,
  name,
  size = "md",
  className = "",
  ...props
}, ref) {
  const sizeClasses = {
    xs: "avatar-sm",
    sm: "avatar-sm",
    md: "avatar-md",
    lg: "avatar-lg",
    xl: "avatar-xl",
  };

  const initials = name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div
      ref={ref}
      className={`avatar ${sizeClasses[size]} ${className}`.trim()}
      role="img"
      aria-label={alt || name || "Avatar"}
      {...props}
    >
      {src ? <img src={src} alt={alt || ""} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} /> : initials}
    </div>
  );
});

Avatar.displayName = "Avatar";

export const AvatarGroup = forwardRef(function AvatarGroup({
  avatars = [],
  max = 5,
  size = "md",
  className = "",
  ...props
}, ref) {
  const visibleAvatars = avatars.slice(0, max);
  const remainingCount = avatars.length - max;

  return (
    <div ref={ref} className={`avatar-group ${className}`.trim()} role="group" aria-label={`${avatars.length} users`} {...props}>
      <div className="avatar-stack">
        {visibleAvatars.map((avatar, index) => (
          <Avatar
            key={avatar.id || index}
            {...avatar}
            size={size}
            className="avatar-stacked"
            style={{ zIndex: visibleAvatars.length - index }}
          />
        ))}
        {remainingCount > 0 && (
          <div
            className={`avatar avatar-stacked ${size === "sm" ? "avatar-sm" : size === "lg" ? "avatar-lg" : "avatar-md"}`}
            style={{ zIndex: 0, background: "var(--color-neutral-100)", color: "var(--color-text-muted)", fontWeight: "var(--font-weight-bold)" }}
          >
            +{remainingCount}
          </div>
        )}
      </div>
    </div>
  );
});

AvatarGroup.displayName = "AvatarGroup";
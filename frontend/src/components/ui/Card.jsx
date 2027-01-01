import { forwardRef } from "react";

export const Card = forwardRef(function Card({
  children,
  className = "",
  padding = "md",
  hover = false,
  ...props
}, ref) {
  const paddingClasses = {
    none: "",
    sm: "card-padding-sm",
    md: "card-padding-md",
    lg: "card-padding-lg",
  };

  return (
    <div
      ref={ref}
      className={`card ${paddingClasses[padding]} ${hover ? "card-hover" : ""} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
});

Card.displayName = "Card";

export const CardHeader = forwardRef(function CardHeader({
  children,
  className = "",
  ...props
}, ref) {
  return (
    <div
      ref={ref}
      className={`card-header ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
});

CardHeader.displayName = "CardHeader";

export const CardBody = forwardRef(function CardBody({
  children,
  className = "",
  ...props
}, ref) {
  return (
    <div
      ref={ref}
      className={`card-body ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
});

CardBody.displayName = "CardBody";

export const CardFooter = forwardRef(function CardFooter({
  children,
  className = "",
  ...props
}, ref) {
  return (
    <div
      ref={ref}
      className={`card-footer ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
});

CardFooter.displayName = "CardFooter";
import type { ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from "react";
import { Link, type LinkProps } from "react-router-dom";

import { Icon, type IconName } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "tertiary";

const BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-control border px-4 py-2 text-control font-semibold no-underline motion-safe:transition-shadow";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "border-ff-accent bg-ff-accent text-ff-accent-foreground",
  secondary: "border-ff-accent bg-transparent text-ff-accent",
  tertiary: "border-transparent bg-transparent text-ff-accent underline underline-offset-4",
};

/** Hover and pressed feedback only while the control is usable. */
const INTERACTIVE =
  "hover:shadow-[inset_0_0_0_2px_currentColor] active:translate-y-px";

/** Pressed toggles use the selected surface with body text (AA in both themes). */
const PRESSED = "aria-pressed:border-ff-accent aria-pressed:bg-ff-selected aria-pressed:text-ff-text";

const INERT = "cursor-not-allowed opacity-55";

// eslint-disable-next-line react-refresh/only-export-components
export function buttonClasses({
  variant = "primary",
  inert = false,
  className = "",
}: {
  variant?: ButtonVariant;
  inert?: boolean;
  className?: string;
}): string {
  return [BASE, VARIANTS[variant], inert ? INERT : INTERACTIVE, PRESSED, className]
    .filter(Boolean)
    .join(" ");
}

type CommonProps = {
  variant?: ButtonVariant;
  /** Decorative icon before the label. */
  icon?: IconName;
  /** Shows progress; the button keeps its name and cannot be activated. */
  loading?: boolean;
  /** Replaces the label while loading, e.g. "Running tests…". */
  loadingLabel?: string;
  children: ReactNode;
  className?: string;
};

function Content({ icon, loading, loadingLabel, children }: CommonProps) {
  return (
    <>
      {loading ? (
        <Icon name="reset" className="motion-safe:animate-spin" />
      ) : (
        icon && <Icon name={icon} />
      )}
      {loading && loadingLabel ? loadingLabel : children}
    </>
  );
}

export type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className"> & {
    /** Toggle buttons: exposes aria-pressed and the selected style. */
    pressed?: boolean;
    /** React 19 passes ref as a prop; it reaches the <button>, e.g. to return focus to a trigger. */
    ref?: Ref<HTMLButtonElement>;
  };

export function Button({
  variant,
  icon,
  loading = false,
  loadingLabel,
  pressed,
  disabled,
  type = "button",
  className,
  children,
  onClick,
  ...rest
}: ButtonProps) {
  const inert = Boolean(disabled) || loading;

  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      aria-pressed={pressed}
      onClick={(event) => {
        if (loading) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      className={buttonClasses({ variant, inert, className })}
    >
      <Content icon={icon} loading={loading} loadingLabel={loadingLabel}>
        {children}
      </Content>
    </button>
  );
}

export type ButtonLinkProps = CommonProps &
  Omit<LinkProps, "children" | "className"> & {
    /** Links cannot be disabled natively; this sets aria-disabled and blocks navigation. */
    disabled?: boolean;
  };

/** A router link that looks like a button. */
export function ButtonLink({
  variant,
  icon,
  disabled = false,
  loading,
  loadingLabel,
  className,
  children,
  onClick,
  ...rest
}: ButtonLinkProps) {
  const inert = disabled || Boolean(loading);

  return (
    <Link
      {...rest}
      aria-disabled={inert || undefined}
      aria-busy={loading || undefined}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (inert) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
      className={buttonClasses({ variant, inert, className })}
    >
      <Content icon={icon} loading={loading} loadingLabel={loadingLabel}>
        {children}
      </Content>
    </Link>
  );
}

export type IconButtonProps = Omit<ButtonProps, "children" | "icon"> & {
  icon: IconName;
  /** Required: the button's accessible name. Also shown as a tooltip. */
  label: string;
};

/** A 44px icon-only button. The name comes from `label`, never from the icon. */
export function IconButton({ icon, label, variant = "secondary", className = "", ...rest }: IconButtonProps) {
  return (
    <Button
      {...rest}
      variant={variant}
      aria-label={label}
      title={label}
      className={`min-w-11 px-0 ${className}`}
    >
      <Icon name={icon} className="size-5" />
    </Button>
  );
}

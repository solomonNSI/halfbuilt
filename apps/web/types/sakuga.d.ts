export {};

declare global {
  interface SakugaFXApi {
    burst(x: number, y: number, opts?: { r?: number }): void;
    puff(x: number, y: number, opts?: { n?: number; size?: number }): void;
    ring(x: number, y: number, opts?: { r?: number }): void;
    slash(x: number, y: number, opts?: { size?: number }): void;
    sfx(
      name: "don" | "pon" | "kachi" | "zuza" | "gogo" | "shu",
      x: number,
      y: number,
      opts?: { size?: number },
    ): void;
  }

  interface Window {
    SakugaFX?: SakugaFXApi;
  }

  interface SakugaButtonElement extends HTMLElement {
    done(stay?: number): void;
    impact(): void;
    disabled: boolean;
  }

  interface SakugaProgressElement extends HTMLElement {
    set(n: number, instant?: boolean): void;
    reset(): void;
    value: number;
    done: boolean;
  }

  interface SakugaToggleElement extends HTMLElement {
    checked: boolean;
    flip(): void;
    disabled: boolean;
  }

  interface SakugaCheckboxElement extends HTMLElement {
    checked: boolean;
    disabled: boolean;
  }

  interface SakugaInputElement extends HTMLElement {
    value: string;
    disabled: boolean;
  }

  interface SakugaToastElement extends HTMLElement {
    show(message?: string): void;
    hide(): void;
    open: boolean;
  }
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "sakuga-button": React.DetailedHTMLProps<
        React.HTMLAttributes<SakugaButtonElement> & {
          variant?: "primary" | "secondary";
          type?: "button" | "submit";
          disabled?: boolean;
        },
        SakugaButtonElement
      >;
      "sakuga-progress": React.DetailedHTMLProps<
        React.HTMLAttributes<SakugaProgressElement> & {
          label?: string;
          value?: number;
        },
        SakugaProgressElement
      >;
      "sakuga-toggle": React.DetailedHTMLProps<
        React.HTMLAttributes<SakugaToggleElement> & {
          label?: string;
          checked?: boolean;
          disabled?: boolean;
          name?: string;
        },
        SakugaToggleElement
      >;
      "sakuga-checkbox": React.DetailedHTMLProps<
        React.HTMLAttributes<SakugaCheckboxElement> & {
          checked?: boolean;
          disabled?: boolean;
          name?: string;
        },
        SakugaCheckboxElement
      >;
      "sakuga-input": React.DetailedHTMLProps<
        React.HTMLAttributes<SakugaInputElement> & {
          label?: string;
          placeholder?: string;
          type?: string;
          disabled?: boolean;
          value?: string;
        },
        SakugaInputElement
      >;
      "sakuga-toast": React.DetailedHTMLProps<
        React.HTMLAttributes<SakugaToastElement> & {
          duration?: number;
        },
        SakugaToastElement
      >;
    }
  }
}
/**
 * InspectorSelect — an accessible dropdown built on Adobe's React Aria
 * (react-aria-components), skinned to the inspector's field look.
 *
 * Native <select> can't be styled to match Draften's panels and gives weak
 * keyboard/AT semantics inside a custom inspector. React Aria's Select is a
 * headless listbox+popover we style with our tokens, with full keyboard support
 * (type-ahead, arrow keys, Esc) and correct ARIA. Used for blend mode + shadow
 * kind; reusable for any inspector enum field.
 */
import {
  Button,
  type Key,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";

export type SelectOption = { value: string; label: string };

type Props = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** accessible label (visually hidden; shown as the field has its own context) */
  label: string;
  /** render the trigger borderless (for inline use, e.g. the Blend field) */
  inline?: boolean;
};

export function InspectorSelect({ value, options, onChange, label, inline }: Props) {
  return (
    <Select
      aria-label={label}
      selectedKey={value}
      onSelectionChange={(k: Key | null) => { if (k != null) onChange(String(k)); }}
      className="dft-select"
    >
      <Button className={inline ? "dft-select-trigger dft-select-trigger--inline" : "dft-select-trigger"}>
        <SelectValue className="dft-select-value" />
        <span aria-hidden className="dft-select-caret">▾</span>
      </Button>
      <Popover className="dft-select-popover">
        <ListBox className="dft-select-listbox" items={options}>
          {(o: SelectOption) => (
            <ListBoxItem id={o.value} textValue={o.label} className="dft-select-item">
              {o.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}

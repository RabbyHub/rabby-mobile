export type UseValueHook = () => {
  value: boolean;
  setValue: (value: boolean) => void;
};

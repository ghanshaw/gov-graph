// `className` adds a modifier to the box (`angular`: square corners, a dark edge; used by the home page's
// results). Without it the box is as on every other page.
export default function SearchBox({ value, onChange, placeholder, autoFocus = false, className }) {
  return (
    <label className={className ? `search ${className}` : 'search'}>
      <span aria-hidden="true">⌕</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={e => onChange(e.target.value)}
      />
    </label>
  );
}

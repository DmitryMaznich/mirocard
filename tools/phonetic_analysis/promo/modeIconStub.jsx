// The real ModeIcon reads the installed deck from IndexedDB; here the icon comes straight from the source tree.
export default function ModeIcon({ iconPath, size = "medium" }) {
  const name = String(iconPath || "").split("/").pop();
  return <img className={`mode-icon mode-icon--${size}`} src={`/@fs/home/user/mirocard/src/topics/renderers/phonetic_analysis/media/icons/${name}`} alt="" aria-hidden="true" />;
}

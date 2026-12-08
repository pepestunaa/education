const faces = ["left", "back", "right", "front", "top"];

export default function Blocks() {
  return <div className="mcc-blocks" aria-hidden="true">
    <div className="mcc-floor" />
    <div className="mcc-tower">
      {faces.map(face => <i key={face} className={`mcc-cube cube-${face}`}><b /><span /><em /></i>)}
    </div>
  </div>;
}

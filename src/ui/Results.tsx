import type { Result } from "../application/search";
import type { CollectionStore } from "../application/store";
import { CardImage, CardName } from "./CardMedia";
import { Edition, Quantity } from "./Edition";

type Props = {
  rows: Result[];
  store: CollectionStore;
  gallery: boolean;
  editing: boolean;
  expanded: boolean;
};

export function Results({ rows, store, gallery, editing, expanded }: Props) {
  if (!rows.length) return null;
  const items = rows.map(({ printing, finish, quantity }) => {
    const key = `${printing.scryfallId}:${finish}`;
    const className = quantity ? undefined : "spellbook-missing";
    const props = { printing, finish, store };
    const edition = <Edition {...props} editing={editing && !expanded} />;
    const editor = editing && <Quantity {...props} />;
    const image = <CardImage printing={printing} tile={gallery} />;
    if (gallery)
      return (
        <article key={key} className={className}>
          {image}
          <div className="spellbook-caption">
            <strong>{printing.name}</strong>
            {!editing && <span>×{quantity}</span>}
          </div>
          <div className="spellbook-tile-meta">{edition}</div>
          {editor}
        </article>
      );
    return (
      <tr key={key} className={className}>
        <td>
          <div className="spellbook-edition">
            {image}
            <div className="spellbook-printing-data">
              <CardName printing={printing} />
              {edition}
            </div>
          </div>
        </td>
        <td>{editor || <span className="spellbook-owned">{quantity}</span>}</td>
      </tr>
    );
  });
  if (gallery) return <div className="spellbook-gallery">{items}</div>;
  return (
    <table>
      <thead>
        <tr>
          <th>Card</th>
          <th>Owned</th>
        </tr>
      </thead>
      <tbody>{items}</tbody>
    </table>
  );
}

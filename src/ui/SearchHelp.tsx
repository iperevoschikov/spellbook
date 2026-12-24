import { useRef } from "react";

export function SearchHelp({ insertNumber }: { insertNumber: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        aria-label="Search syntax"
        title="Search syntax"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current!.showModal();
          dialog.current!.scrollTop = 0;
        }}
      >
        ?
      </button>
      <dialog
        ref={dialog}
        className="spellbook-detail spellbook-help"
        aria-label="Search syntax"
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div>
          <header className="spellbook-controls">
            <strong>Search syntax</strong>
            <button onClick={() => dialog.current!.close()}>Close</button>
          </header>
          <h3>Collector number</h3>
          <p>
            Use <code>cn:</code> before the number printed on the card. A bare
            number searches card names.
          </p>
          <dl>
            <dt>
              <code>cn:107</code>
            </dt>
            <dd>Number 107 in any set</dd>
            <dt>
              <code>s:dmu cn:107</code>
            </dt>
            <dd>Sheoldred, the Apocalypse</dd>
            <dt>
              <code>cn:42a</code>
            </dt>
            <dd>Include the letter suffix</dd>
            <dt>
              <code>cn&gt;=100 cn&lt;200</code>
            </dt>
            <dd>100 through 199</dd>
          </dl>
          <button
            onClick={() => {
              dialog.current!.close();
              insertNumber();
            }}
          >
            Insert cn:107
          </button>
          <h3>Collection filters</h3>
          <p>
            Separate filters with spaces. All must match. Use{" "}
            <code>= != &lt; &lt;= &gt; &gt;=</code> for number, quantity and
            mana value.
          </p>
          <dl>
            <dt>
              <code>thought s:ths</code>
            </dt>
            <dd>
              Partial name and set. Type <code>s:</code> for suggestions.
            </dd>
            <dt>
              <code>is:foil qty&gt;=2</code>
            </dt>
            <dd>
              At least two foils of one printing. Also try{" "}
              <code>is:nonfoil</code> or <code>is:etched</code>.
            </dd>
          </dl>
          <h3>With a local catalog</h3>
          <dl>
            <dt>
              <code>s:dmu qty=0</code>
            </dt>
            <dd>Missing finishes in DMU. Unlock editing to see them.</dd>
            <dt>
              <code>r:rare</code>
            </dt>
            <dd>
              Rare only. Use <code>r:mythic</code> for mythic rares.
            </dd>
            <dt>
              <code>c:ur</code>
            </dt>
            <dd>Both blue and red, possibly other colors</dd>
            <dt>
              <code>id:bg</code>
            </dt>
            <dd>Black, green, both or colorless identity</dd>
            <dt>
              <code>mv&lt;=3</code>
            </dt>
            <dd>Mana value up to 3</dd>
            <dt>
              <code>t:elf</code>
            </dt>
            <dd>Type or subtype</dd>
            <dt>
              <code>o:"draw a card"</code>
            </dt>
            <dd>Phrase in Oracle text</dd>
            <dt>
              <code>f:pioneer</code>
            </dt>
            <dd>Legal in Pioneer</dd>
          </dl>
          <p>Colors: W white, U blue, B black, R red, G green, C colorless.</p>
        </div>
      </dialog>
    </>
  );
}

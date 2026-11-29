// The page frame: a rail on the left, the content beside it. With `head`, the page is a
// single document: the heading sits above the text column and the rail starts level
// with the text (.layout.reading in index.css). With `rail={false}`, the content stands
// alone in one centred column (.layout.solo). Only false means that: an undefined rail is
// one that has not loaded yet, and the page keeps its two columns so it does not jump.
export default function PageLayout({ rail, head, children }) {
  if (head) {
    return (
      <div className="layout reading">
        <header className="doc-head">{head}</header>
        <aside className="rail">{rail}</aside>
        <main className="doc-body">{children}</main>
      </div>
    );
  }
  if (rail === false) {
    return (
      <div className="layout solo">
        <main className="page-main">{children}</main>
      </div>
    );
  }
  return (
    <div className="layout">
      <aside className="rail">{rail}</aside>
      <main className="page-main">{children}</main>
    </div>
  );
}

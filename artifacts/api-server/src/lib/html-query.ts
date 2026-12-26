import { selectAll } from "css-select";
import { getAttributeValue, innerText, removeElement } from "domutils";
import { parseDocument } from "htmlparser2";

type Doc = ReturnType<typeof parseDocument>;
type El = Extract<Doc["children"][number], { attribs: Record<string, string> }>;
/** What we read from: a parsed page, or an element in it. */
export type HtmlNode = Doc | El;

/** Read a web page with CSS selectors: just what the page reader needs (it replaced cheerio, whose parts had known flaws). */
export const parseHtml = (html: string): Doc => parseDocument(html);
export const findAll = (root: HtmlNode, selector: string): El[] => selectAll(selector, root.children) as El[];
export const findFirst = (root: HtmlNode, selector: string): El | undefined => findAll(root, selector)[0];
export const removeAll = (root: HtmlNode, selector: string): void => { for (const el of findAll(root, selector)) removeElement(el); };
export const textOf = (node: HtmlNode | undefined): string => (node ? innerText(node.children).trim() : "");
export const attrOf = (node: El | undefined, name: string): string => (node ? getAttributeValue(node, name) ?? "" : "");
export const tagOf = (node: El): string => node.name.toLowerCase();

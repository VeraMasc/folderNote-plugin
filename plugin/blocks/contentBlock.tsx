import { dotCommaObj as getConfig } from "../../../.sharedModules/Data Parsing"
import { MarkdownPostProcessorContext, TFile, CachedMetadata, MarkdownView, Component, Plugin, OpenViewState, HeadingCache } from '../imports/obsidian';

export const Id = "contentList";

import { PPContext as Context } from "../../../.sharedModules/obsidian/obsidianUtils"
import { getActiveMDView } from "../display/display";
import * as bm from "./bookmark"
import { insertBlockAsHeading, blockAsHeading, bmPattern_, bmHeadingPattern_ } from "./bookmark";

import * as JSX from "../../../.sharedModules/JSX obj"
import { LongBookmark_icon } from "../html";

// TODO: IMPORTANT: Make it refresh when headings are updated

// TODO: Refactor this entire file

/**Block Markdown processor */
export function generateBlock(source, el: HTMLElement, ctx: Context, plugin: Plugin) {
	try {
		const config = getConfig(source) as Config;
		const data = getMetaData_(ctx);
		renderContents_(el, data, config, ctx, plugin);

	} catch (err) {
		console.error(err);
		el.innerText = err + "";
	}

}

let cache:HeadingCache[];

/**Regenerates an existing block to keep it updated*/
export function regenerateBlock(config:Config, el: HTMLElement, ctx: Context, plugin: Plugin) {
	const temp = createDiv({ cls: "block-language-contentList" });
	try {
		const data = getMetaData_(ctx);
		let contents = restrictContents_( ctx, el,  data, config);
		if(config?.listBlocks && data.blocks)
			contents = insertBlockAsHeading(contents, Object.values(data.blocks))
		// TODO: Improve bookmark display
		if(data.blocks?.[bmPattern_])
			contents.unshift(blockAsHeading(data.blocks?.[bmPattern_],2))
		const hasChanged = !checkSameHeadings(contents,cache);
		
		if(hasChanged){
			// if(hasChanged && !!cache){ // HACK: For testing 
			// 	console.warn(`Headings changed ${[...cache].length}=>${[...(data.headings??[])].length}`,{old:[...cache], "new":[...contents]})
			// }
			renderContents_(temp, {...data, headings:contents}, config, ctx, plugin);
			//Replace previous
			el.replaceChildren(temp);
		}
		cache = contents; // ? Redundant?
	} catch (err) {
		temp.innerText = err + "";
		el.replaceChildren(temp);
		cache=[]
		console.error(err)
	}

}

/**Clears the block and updates the cache */
export function clearBlock(contDiv:HTMLElement){
	contDiv.empty()
	cache=[]
}

/**Checks if both heading lists contain the same exact headings */
function checkSameHeadings(a:HeadingCache[],b:HeadingCache[]){
	return a != null && a.length === b?.length && a.every(
		(h,i) =>h.heading === b[i].heading && h.level === b[i].level
	)

}

/**Renders the content of the block */
function renderContents_(el: HTMLElement, data: CachedMetadata, config: Config, ctx: Context, plugin: Plugin) {
	el.parentElement?.addClass("compactBlock");
	data ??= { }; //If no cached data
	const headings = restrictContents_( ctx, el, data, config);
	renderListElements_(el, config, headings);
}

/** Limits the rendering to a specific set of headings if needed
 * @returns list of the contents to display
*/
function restrictContents_( ctx: MarkdownPostProcessorContext, el: HTMLElement, data: CachedMetadata, config: Config) {
	let  headings  = [...(data?.headings ?? [])]; //Avoid operating on metadata
	let { from, relative=true, excludeRoot=true } = config;
	if (relative) {
		//Use parent heading
		const section = ctx.getSectionInfo(el);
		const parentH = headings.filter(
			({position}) => position.start.line < section.lineStart
		).last();
		from = parentH?.heading;
	}

	if (from) {
		headings = getSubheadings_(ctx, el, data, from || null);
		//Remove excess root
		if (excludeRoot && headings?.length) {
			headings.shift();
		}
	}
	return headings;
}

/** Renders the list elements of the table of contents */
function renderListElements_(el: HTMLElement, config: Config, headings: HeadingCache[]) {
	const list = renderHeadingList_(config, headings, el);

	//Remove unnecessary indentation
	let element: Element = list[0].firstElementChild;
	var count = 1;
	while (element?.children.length == 1 && element.firstElementChild.tagName == "OL") {
		element.addClass("no-indent");
		element = element?.firstElementChild?.firstElementChild;
		count++;
	}

	//Depth based border color
	if (count > 1) {
		el.setAttribute("h-depth", count + '');
	}
}

/**Renders the list of headings
 * @param config Rendering config to use
 * @param headings List of headings to render
 * @param el Parent element where the headings should be rendered
*/
function renderHeadingList_(config:Config, headings:HeadingCache[], el:HTMLElement) {
	const maxDepth = (config.maxDepth && Number.parseInt(config.maxDepth)); 

	const list = [el.createEl("ol", { cls: "noteContents" })]
	let line: HTMLLIElement | null = null;

	//Render headings
	for (let head of headings ?? []) {
		let { level, heading } = head;

		if (maxDepth && maxDepth < level)//Limit depth
			continue;

		line = getLine_(level, list, line)
		const href= "#" + heading;
		const props= {
			href, 
			'data-href':href, 
			onclick:config.customLinkEv?
				onHeadingLinkClick()
				:null,
		}
		const link = <a {...props} cls="internal-link" target="_blank" rel="noopener">
			{heading == bmHeadingPattern_? LongBookmark_icon():heading}
		</a>;
		line.append(link)

	}
	return list;
}


/**Generates the specific line of the header block 
 * @param level Current level
 * @param list Lists the parent <ol> of the new line
 * @param line Previous <li> generated (not nested)
*/
function getLine_(level: number, list: Array<HTMLOListElement>, line: HTMLLIElement | null) {
	while (level > list.length) { //Loop to generate nested lines
		const noMarker = level > list.length ? "noMarker" : "";
		line ??= list.last().createEl("li", { cls: `header-level:${list.length} ${noMarker}` })
		list.push(line.createEl("ol"));
		line = null; //This allows for depth increases > 1. (the while loops)
	}
	while (level < list.length) { //Undo nesting when finished
		list.pop();
	}

	return list.last().createEl("li", { cls: "header-level:" + level });
}


/**Obtains headers and subheaders of the given file
 * @param from Header to use as root for the index
 * @returns new list with subheadings
*/
function getSubheadings_(ctx: Context, el: HTMLElement, data: CachedMetadata, from: string) {
	let ret = data.headings;
	if(!ret)
		return [];
	//Ignore if from is null
	if (!from)
		return [...ret];
	const start = Math.max(ret.findIndex((h) => h.heading == from), 0)
	const maxLevel = ret[start]?.level ?? 0
	ret = ret.slice(start + 1)
	let end = ret.findIndex((h) => h.level <= maxLevel)
	if (end == -1) end = undefined;
	ret = ret.slice(0, end)
	ret.unshift(data.headings[start])
	return ret;
}

/**Config parameters of the code block */
export type Config = {
	/**Maximum depth of the headings to render */
	maxDepth?: string,
	/** Use block position to determine parent heading to use as root*/
	relative?,
	/**What header to use as root */
	from?: string,
	/**If root marked with {@link Config.from} should be omitted */
	excludeRoot?: boolean,
	/**Overrides the default click event in case it's blocked */
	customLinkEv?: boolean,
	/** Makes blocks get treated as headings*/
	listBlocks?:boolean;
}

/**Gets the metadata of the current file */
function getMetaData_(ctx: Context) {
	const file = app.vault.getAbstractFileByPath(ctx.sourcePath) as TFile;
	const cache = app.metadataCache.getFileCache(file);
	// console.log({cache,ctx})
	return cache;
}


/**Replaces the default link click event in the cases it doesn't work naturally */
export function onHeadingLinkClick() {
	return (e: MouseEvent) => {
		e.preventDefault()
		const mode = (app.vault as any).getConfig("defaultViewMode");
		const target = e.target as HTMLAnchorElement;
		const path = target.closest('a').getAttribute("data-href");
		const match = path.match(/^(.*)#(.*?)$/)
		const [, filepath, heading] = match; //Separates heading from path

		const activeMDView: MarkdownView = getActiveMDView()?.activeMDView;
		const current = activeMDView?.file;
		const linkFile = (app.metadataCache).getFirstLinkpathDest(filepath, current.path);

		if (target) {
			app.workspace.activeLeaf?.openFile(linkFile,
				{
					active: true, mode,
					eState: {
						active: true,
						focus: true,
						subpath: heading,
					}
				} as OpenViewState
			);
		}
	}

}
import { locToPos } from ".sharedModules/obsidian/obsidianUtils";
import { bmPattern_ } from "../blocks/bookmark";
import { navigateNext_, navigatePrev_ } from "../display/nav";
import { IndexData } from "../indexing/indexData";
import FI_Plugin from "../main"
import {App, Editor, EditorPosition, MarkdownView, Modal, Notice, Plugin} from '../imports/obsidian';

export function addCommands(this:FI_Plugin){
        // This adds a simple command that can be triggered anywhere
        this.addCommand({
            id: 'nav-next',
            name: 'Go to next navigable note',
            checkCallback: noteCallback_(this,(note, checking)=>{
                if(note?.config.nav){
                    if(!checking){
                        navigateNext_(note)
                    }
                    return true
                }
            })
           
        });

        this.addCommand({
            id: 'nav-prev',
            name: 'Go to previous navigable note',
            checkCallback: noteCallback_(this,(note, checking)=>{
                if(note?.config.nav){
                    if(!checking){
                        navigatePrev_(note)
                    }
                    return true
                }
            })
        });
        
        this.addCommand({
            id: 'goto-bookmark',
            name: 'Go to bookmarked block',
            checkCallback: noteCallback_(this,(note, checking, view:MarkdownView)=>{
                const cache = note?.getMetaData()
                const bookmark = cache?.blocks?.[bmPattern_]
                if(bookmark){
                    if(!checking){
                        view.editor.hasFocus()
                        const path = note.filePath;
                        let action = ()=>app.workspace.openLinkText(path+"#^-", "",false,);
                        app.workspace.getActiveViewOfType(MarkdownView).leaf.loadIfDeferred()
                            .then(action)
                            .then(action) // HACK: Repeated to force proper loading and scroll
                        
                    }   
                    return true
                }
            })
        });
        
        this.addCommand({
            id: 'create-bookmark',
            name: 'Bookmark current block',
            checkCallback: noteCallback_(this,(note, checking, view)=>{
                const cache = note?.getMetaData(), editor = view.editor;
                const bookmark = cache?.blocks?.[bmPattern_]
                if((view as MarkdownView)?.getMode?.() == 'source'){ //Check if in edit mode
                    const location = editor.getCursor("head");
                    let blockLine = editor.getLine(location.line)
                    
                    if(!checking){
                        if(!blockLine){
                            new Notice("Can't bookmark empty blocks");
                            return false; //No block to bookmark
                        }
                        if(bookmark){
                            const {line} = bookmark.position.end
                            let str = editor.getLine(line);
                            // console.log(str)
                            if(str.endsWith("^-"))
                                editor.setLine(line,str.slice(0,-2))
                        }
                        

                        location.ch=blockLine.length;
                        editor.setSelection(location)
                        editor.replaceSelection("^-","FN-index")

                    }   
                    return true
                }
            })
        });

        this.addCommand({
                id: 'create-content-list',
                name: 'Insert Content List',
            checkCallback: noteCallback_(this,(note, checking, view)=>{
                if((view as MarkdownView)?.getMode?.() == 'source'){ //Check if in edit mode
                    if(!checking){
                        view.editor.replaceSelection(`\`\`\`contentList\n\n\`\`\``)
                        // TODO: Consider unifying with context menu 
                    }
                    return true;
                }
                return false;
            })
            
        });
}

/**Acts as a base for note based commands */
export function noteCallback_(plugin:FI_Plugin ,fn:(note:IndexData,checking:boolean, view?:MarkdownView)=>boolean):(checking:boolean)=>boolean{
    return (checking:boolean)=>{
        const view = app.workspace.getActiveViewOfType(MarkdownView);
        if(view?.file){
            const note = plugin.tree.getNode(view?.file)
            return fn(note,checking, view);
        }
        return false;
    }
}
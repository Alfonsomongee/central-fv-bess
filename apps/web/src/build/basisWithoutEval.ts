/**
 * The transcoder of KTX2 textures (Basis Universal, in three.js) writes the functions that join its two
 * languages as text and evaluates them. The security policy of the site forbids that (`vercel.json`), and the
 * textures would never arrive. The build puts closures that do the same in their place, as
 * Emscripten itself does with `-sDYNAMIC_EXECUTION=0` (ADR 0048).
 */
import type { Plugin } from "vite";

const METHOD = "let[args,invokerFnBody]=createJsInvoker(argTypes,isClassMethodFunc,returns,isAsync);args.push(invokerFnBody);var invokerFn=newFunc(Function,args)(...closureArgs);";

const METHOD_CLOSURE = `var invokerFn=function(...args){
if(args.length!==argCount-2){throwBindingError("function "+humanName+" called with "+args.length+" arguments, expected "+(argCount-2))}
var destructors=needsDestructorStack?[]:null;
var thisWired=isClassMethodFunc?argTypes[1]["toWireType"](destructors,this):undefined;
var wired=args.map((arg,i)=>argTypes[i+2]["toWireType"](destructors,arg));
var rv=isClassMethodFunc?cppInvokerFunc(cppTargetFunc,thisWired,...wired):cppInvokerFunc(cppTargetFunc,...wired);
if(needsDestructorStack){runDestructors(destructors)}else{for(var i=isClassMethodFunc?1:2;i<argTypes.length;++i){if(argTypes[i].destructorFunction!==null){argTypes[i].destructorFunction(i===1?thisWired:wired[i-2])}}}
if(returns){return argTypes[0]["fromWireType"](rv)}
};`;

const CALLER = "var invokerFunction=newFunc(Function,params)(...args);";

const CALLER_CLOSURE = `var invokerFunction=function(obj,func,destructorsRef,args){
var at=0;
var read=types.map((type)=>{var value=type.readValueFromPointer(args+at);at+=type["argPackAdvance"];return value});
var rv=kind===1?Reflect.construct(func,read):kind===0?func.call(obj,...read):func.call(...read);
if(!retType.isVoid){return emval_returnValue(retType,destructorsRef,rv)}
};`;

export function basisWithoutEval(source: string): string {
  let out = source;
  for (const [text, closure] of [
    [METHOD, METHOD_CLOSURE],
    [CALLER, CALLER_CLOSURE],
  ] as const) {
    if (out.split(text).length !== 2) throw new Error("The KTX2 transcoder of three.js has changed: review src/build/basisWithoutEval.ts");
    out = out.replace(text, () => closure);
  }
  return out;
}

export function basisWithoutEvalPlugin(): Plugin {
  return {
    name: "vega-basis-without-eval",
    generateBundle(_options, bundle) {
      const file = Object.values(bundle).find((f) => f.type === "asset" && /basis_transcoder-[^/]*\.js$/.test(f.fileName));
      if (file?.type !== "asset") throw new Error("The KTX2 transcoder is not in the build");
      file.source = basisWithoutEval(typeof file.source === "string" ? file.source : new TextDecoder().decode(file.source));
    },
  };
}

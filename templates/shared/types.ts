// A PLACEHOLDER until the content types of your site are generated. It holds what @exponentialcms/codegen writes for
// the classes of a standard Exponential install (folder, article, image, user), so the app compiles and runs against
// such a site right away. Replace it with the types of YOUR site:
//
//   EXPONENTIAL_API_KEY=expk_... npm run codegen
//
// with a key of a signed-in user (a public read key cannot read contentClasses). The command overwrites this file.
/* eslint-disable */
import type * as Exp from "@exponentialcms/datatypes";

/** The schema hash the types were generated from (siteaccess { schemaHash }). */
export const SCHEMA_HASH = "";
/** The languages of the siteaccess. */
export const LANGUAGES = ["eng-GB"] as const;

/** Folder (class folder) */
export interface folder extends Exp.ContentBase {
  __typename?: "folder";
  classIdentifier: "folder";
  /** Name — ezstring, required */
  name_field: string | null;
  /** Short name — ezstring */
  short_name: string | null;
  /** Summary — ezxmltext */
  short_description: Exp.RichText | null;
  /** Description — ezxmltext */
  description: Exp.RichText | null;
  /** Display sub items — ezboolean */
  show_children: boolean | null;
  /** Tags — ezkeyword */
  tags: string[];
  /** Publish date — ezdatetime */
  publish_date: string | null;
  /** Meta Data — xrowmetadata */
  metadata: Exp.Metadata | null;
}

/** Article (class article) */
export interface article extends Exp.ContentBase {
  __typename?: "article";
  classIdentifier: "article";
  /** Title — ezstring, required */
  title: string | null;
  /** Short title — ezstring */
  short_title: string | null;
  /** Author — ezauthor */
  author: Exp.Author[];
  /** Intro — ezxmltext */
  intro: Exp.RichText | null;
  /** Body — ezxmltext */
  body: Exp.RichText | null;
  /** Enable comments — ezboolean */
  enable_comments: boolean | null;
  /** Image — ezobjectrelation */
  image: AnyContent | null;
  /** Meta Data — xrowmetadata */
  metadata: Exp.Metadata | null;
}

/** Image (class image) */
export interface image extends Exp.ContentBase {
  __typename?: "image";
  classIdentifier: "image";
  /** Name — ezstring, required */
  name_field: string | null;
  /** Caption — ezxmltext */
  caption: Exp.RichText | null;
  /** Image — ezimage */
  image: Exp.Image | null;
  /** Meta Data — xrowmetadata */
  metadata: Exp.Metadata | null;
}

/** User (class user) */
export interface user extends Exp.ContentBase {
  __typename?: "user";
  classIdentifier: "user";
  /** First name — ezstring, required */
  first_name: string | null;
  /** Last name — ezstring, required */
  last_name: string | null;
  /** Signature — eztext */
  signature: string | null;
  /** Image — ezimage */
  image: Exp.Image | null;
}

/** Every content type of the schema. */
export type AnyContent = folder | article | image | user;

/** The content type of each class identifier. */
export interface ContentByClass {
  folder: folder;
  article: article;
  image: image;
  user: user;
}

export type ClassIdentifier = keyof ContentByClass;

/** Narrows a content to its class. */
export function isClass<K extends ClassIdentifier>(content: { classIdentifier: string } | null | undefined, identifier: K): content is ContentByClass[K] {
  return content?.classIdentifier === identifier;
}

/** The fields of each class: the attribute, its datatype and what the class says of it. */
export const CLASS_FIELDS = {
  folder: {
    name: { field: "name_field", datatype: "ezstring", required: true, translatable: true },
    short_name: { field: "short_name", datatype: "ezstring", required: false, translatable: true },
    short_description: { field: "short_description", datatype: "ezxmltext", required: false, translatable: true },
    description: { field: "description", datatype: "ezxmltext", required: false, translatable: true },
    show_children: { field: "show_children", datatype: "ezboolean", required: false, translatable: true },
    tags: { field: "tags", datatype: "ezkeyword", required: false, translatable: true },
    publish_date: { field: "publish_date", datatype: "ezdatetime", required: false, translatable: true },
    metadata: { field: "metadata", datatype: "xrowmetadata", required: false, translatable: true },
  },
  article: {
    title: { field: "title", datatype: "ezstring", required: true, translatable: true },
    short_title: { field: "short_title", datatype: "ezstring", required: false, translatable: true },
    author: { field: "author", datatype: "ezauthor", required: false, translatable: true },
    intro: { field: "intro", datatype: "ezxmltext", required: false, translatable: true },
    body: { field: "body", datatype: "ezxmltext", required: false, translatable: true },
    enable_comments: { field: "enable_comments", datatype: "ezboolean", required: false, translatable: true },
    image: { field: "image", datatype: "ezobjectrelation", required: false, translatable: true },
    metadata: { field: "metadata", datatype: "xrowmetadata", required: false, translatable: true },
  },
  image: {
    name: { field: "name_field", datatype: "ezstring", required: true, translatable: true },
    caption: { field: "caption", datatype: "ezxmltext", required: false, translatable: true },
    image: { field: "image", datatype: "ezimage", required: false, translatable: true },
    metadata: { field: "metadata", datatype: "xrowmetadata", required: false, translatable: true },
  },
  user: {
    first_name: { field: "first_name", datatype: "ezstring", required: true, translatable: true },
    last_name: { field: "last_name", datatype: "ezstring", required: true, translatable: true },
    signature: { field: "signature", datatype: "eztext", required: false, translatable: true },
    image: { field: "image", datatype: "ezimage", required: false, translatable: true },
  },
} as const;

/** The values a mutation writes for each class, by attribute identifier (files go as uploads). */
export interface FieldInputsByClass {
  folder: {
    name: Exp.FieldValueInputs["ezstring"];
    short_name?: Exp.FieldValueInputs["ezstring"];
    short_description?: Exp.FieldValueInputs["ezxmltext"];
    description?: Exp.FieldValueInputs["ezxmltext"];
    show_children?: Exp.FieldValueInputs["ezboolean"];
    tags?: Exp.FieldValueInputs["ezkeyword"];
    publish_date?: Exp.FieldValueInputs["ezdatetime"];
    metadata?: string;
  };
  article: {
    title: Exp.FieldValueInputs["ezstring"];
    short_title?: Exp.FieldValueInputs["ezstring"];
    author?: Exp.FieldValueInputs["ezauthor"];
    intro?: Exp.FieldValueInputs["ezxmltext"];
    body?: Exp.FieldValueInputs["ezxmltext"];
    enable_comments?: Exp.FieldValueInputs["ezboolean"];
    image?: Exp.FieldValueInputs["ezobjectrelation"];
    metadata?: string;
  };
  image: {
    name: Exp.FieldValueInputs["ezstring"];
    caption?: Exp.FieldValueInputs["ezxmltext"];
    metadata?: string;
  };
  user: {
    first_name: Exp.FieldValueInputs["ezstring"];
    last_name: Exp.FieldValueInputs["ezstring"];
    signature?: Exp.FieldValueInputs["eztext"];
  };
}

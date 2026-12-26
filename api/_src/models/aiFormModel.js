export const formSchema = {
    type: "object",
    properties: {
        formName: {
            type: "string"
        },

        fields: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    type: {
                        type: "string",
                        enum: [
                            "text",
                            "textarea",
                            "email",
                            "password",
                            "number",
                            "decimal",
                            "currency",
                            "mobile",
                            "date",
                            "timestamp",
                            "checkbox",
                            "toggle",
                            "radio",
                            "dropdown",
                            "multiselect",
                            "heading",
                            "file",
                            "table"
                        ]
                    },

                    name: {
                        type: "string"
                    },

                    label: {
                        type: "string"
                    },

                    value: {
                        type: ["string", "number", "boolean", "null"]
                    },

                    placeholder: {
                        type: ["string", "null"]
                    },

                    required: {
                        type: "boolean"
                    },

                    disabled: {
                        type: "boolean"
                    },

                    width: {
                        type: "string",
                        enum: [
                            "100%",
                            "50%",
                            "33%",
                            "25%"
                        ]
                    },

                    options: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                label: {
                                    type: "string"
                                },
                                value: {
                                    type: ["string", "number", "boolean"]
                                }
                            },
                            required: ["label", "value"],
                            additionalProperties: false
                        }
                    },

                    columns: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                id: { type: "string" },
                                name: { type: "string" },
                                label: { type: "string" },
                                type: {
                                    type: "string",
                                    enum: [
                                        "text",
                                        "number",
                                        "date",
                                        "dropdown",
                                        "checkbox",
                                        "email",
                                        "currency",
                                        "textarea"
                                    ]
                                },
                                placeholder: { type: ["string", "null"] },
                                options: {
                                    type: "array",
                                    items: {
                                        type: "object",
                                        properties: {
                                            label: { type: "string" },
                                            value: { type: ["string", "number", "boolean"] }
                                        },
                                        required: ["label", "value"],
                                        additionalProperties: false
                                    }
                                },
                                required: { type: "boolean" },
                                currency: { type: ["string", "null"] },
                                defaultValue: { type: ["string", "number", "boolean", "null"] },
                                width: { type: ["string", "null"] }
                            },
                            required: [
                                "id",
                                "name",
                                "label",
                                "type",
                                "placeholder",
                                "options",
                                "required",
                                "currency",
                                "defaultValue",
                                "width"
                            ],
                            additionalProperties: false
                        }
                    },

                    validations: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                type: {
                                    type: "string",
                                    enum: [
                                        "required",
                                        "email",
                                        "min",
                                        "max",
                                        "minLength",
                                        "maxLength",
                                        "pattern"
                                    ]
                                },
                                value: {
                                    type: ["string", "number", "boolean", "null"]
                                }
                            },
                            required: ["type", "value"],
                            additionalProperties: false
                        }
                    },

                    min: {
                        type: ["number", "null"]
                    },

                    max: {
                        type: ["number", "null"]
                    },

                    pattern: {
                        type: ["string", "null"]
                    },

                    precision: {
                        type: ["number", "null"]
                    },

                    currency: {
                        type: ["string", "null"]
                    },

                    headingTextAlignment: {
                        type: ["string", "null"],
                        enum: [
                            "left",
                            "center",
                            "right",
                            "",
                            null
                        ]
                    }
                },

                required: [
                    "type",
                    "name",
                    "label",
                    "value",
                    "placeholder",
                    "required",
                    "disabled",
                    "width",
                    "options",
                    "columns",
                    "validations",
                    "min",
                    "max",
                    "pattern",
                    "precision",
                    "currency",
                    "headingTextAlignment"
                ],

                additionalProperties: false
            }
        }
    },

    required: [
        "formName",
        "fields"
    ],

    additionalProperties: false
};